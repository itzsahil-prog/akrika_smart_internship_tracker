const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const validator = require('validator');
const fs = require('fs');
const path = require('path');

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

// Rate limiting configuration
const createRateLimit = (windowMs, max, message) => {
    return rateLimit({
        windowMs,
        max,
        message: { error: message },
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) => {
            console.log(`Rate limit exceeded for IP: ${req.ip}`);
            res.status(429).json({ error: message });
        }
    });
};

// Different rate limits for different endpoints
const rateLimits = {
    // General API rate limit
    general: createRateLimit(
        15 * 60 * 1000, // 15 minutes
        100, // limit each IP to 100 requests per windowMs
        'Too many requests from this IP, please try again later'
    ),
    
    // Authentication rate limit (stricter)
    auth: createRateLimit(
        15 * 60 * 1000, // 15 minutes
        5, // limit each IP to 5 requests per windowMs
        'Too many login attempts, please try again later'
    ),
    
    // Email sending rate limit
    email: createRateLimit(
        60 * 60 * 1000, // 1 hour
        20, // limit each IP to 20 emails per hour
        'Too many emails sent, please try again later'
    ),
    
    // File upload rate limit
    upload: createRateLimit(
        15 * 60 * 1000, // 15 minutes
        10, // limit each IP to 10 uploads per windowMs
        'Too many file uploads, please try again later'
    )
};

// Security headers configuration
const securityHeaders = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"],
            objectSrc: ["'none'"],
            frameSrc: ["'none'"],
            upgradeInsecureRequests: [],
        },
    },
    crossOriginEmbedderPolicy: false, // Disable for file uploads
    hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
    }
});

// Request logging configuration
const requestLogger = morgan('combined', {
    stream: fs.createWriteStream(path.join(logsDir, 'access.log'), { flags: 'a' })
});

const errorLogger = morgan('combined', {
    stream: fs.createWriteStream(path.join(logsDir, 'error.log'), { flags: 'a' }),
    skip: (req, res) => res.statusCode < 400
});

// Input validation middleware
const validateInput = {
    // Email validation
    email: (req, res, next) => {
        const { email } = req.body;
        if (email && !validator.isEmail(email)) {
            return res.status(400).json({ error: 'Invalid email format' });
        }
        next();
    },
    
    // Phone validation
    phone: (req, res, next) => {
        const { phone } = req.body;
        if (phone && !validator.isMobilePhone(phone, 'any')) {
            return res.status(400).json({ error: 'Invalid phone number format' });
        }
        next();
    },
    
    // Required fields validation
    required: (fields) => {
        return (req, res, next) => {
            const missingFields = [];
            fields.forEach(field => {
                if (!req.body[field] || req.body[field].toString().trim() === '') {
                    missingFields.push(field);
                }
            });
            
            if (missingFields.length > 0) {
                return res.status(400).json({ 
                    error: `Missing required fields: ${missingFields.join(', ')}` 
                });
            }
            next();
        };
    },
    
    // Sanitize input
    sanitize: (req, res, next) => {
        // Sanitize string fields
        const sanitizeValue = (value) => {
            if (typeof value === 'string') {
                return validator.escape(value.trim());
            }
            return value;
        };
        
        // Recursively sanitize all string values in req.body
        const sanitizeObject = (obj) => {
            for (let key in obj) {
                if (obj.hasOwnProperty(key)) {
                    if (typeof obj[key] === 'object' && obj[key] !== null) {
                        sanitizeObject(obj[key]);
                    } else {
                        obj[key] = sanitizeValue(obj[key]);
                    }
                }
            }
        };
        
        if (req.body) {
            sanitizeObject(req.body);
        }
        
        next();
    }
};

// File upload security
const fileUploadSecurity = {
    // Check file type
    allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    
    validateFileType: (req, res, next) => {
        if (!req.file) {
            return next();
        }
        
        if (!fileUploadSecurity.allowedTypes.includes(req.file.mimetype)) {
            return res.status(400).json({ 
                error: 'File type not allowed. Allowed types: JPEG, PNG, GIF, PDF, DOC, DOCX' 
            });
        }
        
        next();
    },
    
    // Check file size (handled by multer, but double-check)
    validateFileSize: (maxSize = 10 * 1024 * 1024) => { // 10MB default
        return (req, res, next) => {
            if (!req.file) {
                return next();
            }
            
            if (req.file.size > maxSize) {
                return res.status(400).json({ 
                    error: `File too large. Maximum size: ${maxSize / (1024 * 1024)}MB` 
                });
            }
            
            next();
        };
    }
};

// API key validation (for external integrations)
const validateApiKey = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    const validApiKeys = process.env.API_KEYS ? process.env.API_KEYS.split(',') : [];
    
    // Only check API key for specific routes
    if (req.path.startsWith('/api/external/') && validApiKeys.length > 0) {
        if (!apiKey || !validApiKeys.includes(apiKey)) {
            return res.status(401).json({ error: 'Invalid or missing API key' });
        }
    }
    
    next();
};

// Request monitoring
const requestMonitor = (req, res, next) => {
    req.startTime = Date.now();
    
    // Log suspicious activity
    const suspiciousPatterns = [
        /script/i,
        /<script/i,
        /javascript:/i,
        /onload/i,
        /onerror/i
    ];
    
    const checkSuspicious = (value) => {
        if (typeof value === 'string') {
            return suspiciousPatterns.some(pattern => pattern.test(value));
        }
        return false;
    };
    
    // Check URL and body for suspicious content
    let suspicious = false;
    if (checkSuspicious(req.url)) {
        suspicious = true;
    }
    
    if (req.body) {
        const bodyString = JSON.stringify(req.body);
        if (checkSuspicious(bodyString)) {
            suspicious = true;
        }
    }
    
    if (suspicious) {
        console.warn(`Suspicious request detected from IP: ${req.ip}, URL: ${req.url}`);
        // Log to security log
        fs.appendFileSync(
            path.join(logsDir, 'security.log'),
            `${new Date().toISOString()} - Suspicious request from ${req.ip}: ${req.method} ${req.url}\n`
        );
    }
    
    next();
};

const errorHandler = (err, req, res, next) => {
    console.error('Error:', err);

    // Log error
    const errorLog = {
        timestamp: new Date().toISOString(),
        error: err.message,
        stack: err.stack,
        url: req.url,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent')
    };

    fs.appendFileSync(
        path.join(logsDir, 'error.log'),
        JSON.stringify(errorLog) + '\n'
    );

    const isDevelopment = process.env.NODE_ENV === 'development';

    res.status(err.status || 500).json({
        error: err.message || 'Internal server error',
        ...(isDevelopment && { stack: err.stack })
    });
};

const corsOptions = {
    origin: (origin, callback) => {
        const allowedOrigins = process.env.ALLOWED_ORIGINS 
            ? process.env.ALLOWED_ORIGINS.split(',')
            : ['http://localhost:3000', 'http://localhost:3001'];
        
        if (!origin) return callback(null, true);
        
        if (allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
    optionsSuccessStatus: 200
};

const timeout = (duration = 30000) => { 
    return (req, res, next) => {
        req.setTimeout(duration, () => {
            res.status(408).json({ error: 'Request timeout' });
        });
        next();
    };
};

const healthCheck = (req, res) => {
    const uptime = process.uptime();
    const memUsage = process.memoryUsage();
    
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: Math.floor(uptime / 60) + ' minutes',
        memory: {
            used: Math.round(memUsage.heapUsed / 1024 / 1024) + ' MB',
            total: Math.round(memUsage.heapTotal / 1024 / 1024) + ' MB'
        },
        environment: process.env.NODE_ENV || 'development'
    });
};

module.exports = {
    rateLimits,
    securityHeaders,
    requestLogger,
    errorLogger,
    validateInput,
    fileUploadSecurity,
    validateApiKey,
    requestMonitor,
    errorHandler,
    corsOptions,
    timeout,
    healthCheck,
    compression: compression()
};