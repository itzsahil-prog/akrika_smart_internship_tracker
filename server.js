const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const multer = require('multer');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/akrika_internship', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
})
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => console.error('❌ MongoDB connection error:', err));

// Mongoose Schemas
const internSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true },
    university: String,
    department: { 
        type: String, 
        enum: ['web-development', 'mobile-development', 'data-science', 'ui-ux', 'digital-marketing'],
        required: true 
    },
    level: { 
        type: String, 
        enum: ['beginner', 'intermediate', 'advanced'],
        default: 'beginner'
    },
    skills: [String],
    expectations: String,
    progress: { type: Number, default: 0 },
    status: { 
        type: String, 
        enum: ['active', 'pending', 'completed', 'suspended'],
        default: 'active'
    },
    joinDate: { type: Date, default: Date.now },
    completionDate: Date,
    mentorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    profileImage: String,
    documents: [{
        name: String,
        url: String,
        uploadDate: { type: Date, default: Date.now }
    }]
}, {
    timestamps: true
});

const taskSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: String,
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Intern', required: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    department: String,
    dueDate: Date,
    priority: { 
        type: String, 
        enum: ['low', 'medium', 'high'],
        default: 'medium'
    },
    status: { 
        type: String, 
        enum: ['pending', 'in-progress', 'completed', 'overdue'],
        default: 'pending'
    },
    attachments: [{
        name: String,
        url: String,
        uploadDate: { type: Date, default: Date.now }
    }],
    submissions: [{
        submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Intern' },
        submissionText: String,
        submissionFiles: [String],
        submissionDate: { type: Date, default: Date.now },
        grade: Number,
        feedback: String
    }],
    completedDate: Date
}, {
    timestamps: true
});

const certificateSchema = new mongoose.Schema({
    internId: { type: mongoose.Schema.Types.ObjectId, ref: 'Intern', required: true },
    certificateId: { type: String, unique: true, required: true },
    type: { 
        type: String, 
        enum: ['completion', 'excellence', 'participation', 'project'],
        required: true 
    },
    issueDate: { type: Date, default: Date.now },
    validUntil: Date,
    status: { 
        type: String, 
        enum: ['draft', 'issued', 'revoked'],
        default: 'issued'
    },
    templateUsed: String,
    certificateData: {
        internName: String,
        department: String,
        completionDate: Date,
        grade: String,
        skills: [String]
    },
    pdfUrl: String,
    emailSent: { type: Boolean, default: false },
    emailSentDate: Date
}, {
    timestamps: true
});

const messageSchema = new mongoose.Schema({
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recipients: [{
        type: { type: String, enum: ['intern', 'department', 'all'] },
        target: String // intern ID, department name, or 'all'
    }],
    subject: String,
    content: { type: String, required: true },
    messageType: { 
        type: String, 
        enum: ['email', 'whatsapp', 'both'],
        default: 'email'
    },
    status: { 
        type: String, 
        enum: ['draft', 'sent', 'failed'],
        default: 'draft'
    },
    sentDate: Date,
    templateUsed: String,
    readBy: [{
        internId: { type: mongoose.Schema.Types.ObjectId, ref: 'Intern' },
        readDate: { type: Date, default: Date.now }
    }]
}, {
    timestamps: true
});

const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { 
        type: String, 
        enum: ['admin', 'mentor', 'hr'],
        default: 'mentor'
    },
    fullName: String,
    department: String,
    isActive: { type: Boolean, default: true }
}, {
    timestamps: true
});

// Models
const Intern = mongoose.model('Intern', internSchema);
const Task = mongoose.model('Task', taskSchema);
const Certificate = mongoose.model('Certificate', certificateSchema);
const Message = mongoose.model('Message', messageSchema);
const User = mongoose.model('User', userSchema);

// File upload configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'public/uploads/');
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage, limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB limit

// Email configuration
const transporter = nodemailer.createTransporter({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }
    
    jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret', (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
};

// API Routes

// Auth Routes
app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ 
            $or: [{ username }, { email: username }] 
        });
        
        if (!user || !await bcrypt.compare(password, user.password)) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const token = jwt.sign(
            { userId: user._id, role: user.role },
            process.env.JWT_SECRET || 'fallback_secret',
            { expiresIn: '24h' }
        );
        
        res.json({ 
            token, 
            user: { 
                id: user._id, 
                username: user.username, 
                role: user.role,
                fullName: user.fullName 
            } 
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password, fullName, role, department } = req.body;
        
        const hashedPassword = await bcrypt.hash(password, 10);
        const user = new User({
            username,
            email,
            password: hashedPassword,
            fullName,
            role: role || 'mentor',
            department
        });
        
        await user.save();
        res.status(201).json({ message: 'User created successfully' });
    } catch (error) {
        if (error.code === 11000) {
            res.status(400).json({ error: 'Username or email already exists' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

// Intern Routes
app.get('/api/interns', authenticateToken, async (req, res) => {
    try {
        const { department, status, search, page = 1, limit = 10 } = req.query;
        const filter = {};
        
        if (department) filter.department = department;
        if (status) filter.status = status;
        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }
        
        const interns = await Intern.find(filter)
            .populate('mentorId', 'fullName')
            .sort({ createdAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);
            
        const total = await Intern.countDocuments(filter);
        
        res.json({
            interns,
            totalPages: Math.ceil(total / limit),
            currentPage: page,
            total
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/interns', authenticateToken, async (req, res) => {
    try {
        const internData = { ...req.body };
        if (req.body.skills && typeof req.body.skills === 'string') {
            internData.skills = req.body.skills.split(',').map(skill => skill.trim());
        }
        
        const intern = new Intern(internData);
        await intern.save();
        
        res.status(201).json({ message: 'Intern registered successfully', intern });
    } catch (error) {
        if (error.code === 11000) {
            res.status(400).json({ error: 'Email already exists' });
        } else {
            res.status(500).json({ error: error.message });
        }
    }
});

app.get('/api/interns/:id', authenticateToken, async (req, res) => {
    try {
        const intern = await Intern.findById(req.params.id).populate('mentorId', 'fullName');
        if (!intern) {
            return res.status(404).json({ error: 'Intern not found' });
        }
        res.json(intern);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/interns/:id', authenticateToken, async (req, res) => {
    try {
        const updateData = { ...req.body };
        if (req.body.skills && typeof req.body.skills === 'string') {
            updateData.skills = req.body.skills.split(',').map(skill => skill.trim());
        }
        
        const intern = await Intern.findByIdAndUpdate(
            req.params.id, 
            updateData, 
            { new: true, runValidators: true }
        );
        
        if (!intern) {
            return res.status(404).json({ error: 'Intern not found' });
        }
        
        res.json({ message: 'Intern updated successfully', intern });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/interns/:id', authenticateToken, async (req, res) => {
    try {
        const intern = await Intern.findByIdAndDelete(req.params.id);
        if (!intern) {
            return res.status(404).json({ error: 'Intern not found' });
        }
        
        // Clean up related tasks and certificates
        await Task.deleteMany({ assignedTo: req.params.id });
        await Certificate.deleteMany({ internId: req.params.id });
        
        res.json({ message: 'Intern deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Task Routes
app.get('/api/tasks', authenticateToken, async (req, res) => {
    try {
        const { assignedTo, status, department, page = 1, limit = 10 } = req.query;
        const filter = {};
        
        if (assignedTo) filter.assignedTo = assignedTo;
        if (status) filter.status = status;
        if (department) filter.department = department;
        
        const tasks = await Task.find(filter)
            .populate('assignedTo', 'name email department')
            .populate('assignedBy', 'fullName')
            .sort({ createdAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);
            
        const total = await Task.countDocuments(filter);
        
        res.json({
            tasks,
            totalPages: Math.ceil(total / limit),
            currentPage: page,
            total
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/tasks', authenticateToken, async (req, res) => {
    try {
        const task = new Task({
            ...req.body,
            assignedBy: req.user.userId
        });
        await task.save();
        
        await task.populate('assignedTo', 'name email');
        
        res.status(201).json({ message: 'Task created successfully', task });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/tasks/:id', authenticateToken, async (req, res) => {
    try {
        const task = await Task.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        ).populate('assignedTo', 'name email');
        
        if (!task) {
            return res.status(404).json({ error: 'Task not found' });
        }
        
        // Update intern progress if task is completed
        if (req.body.status === 'completed' && task.status !== 'completed') {
            await updateInternProgress(task.assignedTo._id);
        }
        
        res.json({ message: 'Task updated successfully', task });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/tasks/:id', authenticateToken, async (req, res) => {
    try {
        const task = await Task.findByIdAndDelete(req.params.id);
        if (!task) {
            return res.status(404).json({ error: 'Task not found' });
        }
        res.json({ message: 'Task deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Certificate Routes
app.get('/api/certificates', authenticateToken, async (req, res) => {
    try {
        const { internId, status, type } = req.query;
        const filter = {};
        
        if (internId) filter.internId = internId;
        if (status) filter.status = status;
        if (type) filter.type = type;
        
        const certificates = await Certificate.find(filter)
            .populate('internId', 'name email department')
            .sort({ createdAt: -1 });
            
        res.json(certificates);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/certificates', authenticateToken, async (req, res) => {
    try {
        const { internId, type } = req.body;
        
        const intern = await Intern.findById(internId);
        if (!intern) {
            return res.status(404).json({ error: 'Intern not found' });
        }
        
        const certificateId = `AKRIKA-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
        
        const certificate = new Certificate({
            internId,
            certificateId,
            type,
            certificateData: {
                internName: intern.name,
                department: intern.department,
                completionDate: new Date(),
                skills: intern.skills
            }
        });
        
        await certificate.save();
        await certificate.populate('internId', 'name email');
        
        res.status(201).json({ message: 'Certificate generated successfully', certificate });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/certificates/:id/email', authenticateToken, async (req, res) => {
    try {
        const cert = await Certificate.findById(req.params.id)
            .populate('internId', 'name email');
            
        if (!cert) {
            return res.status(404).json({ error: 'Certificate not found' });
        }
        
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: cert.internId.email,
            subject: `🎓 Your Certificate from Akrika Technologies - ${cert.certificateId}`,
            html: `
                <h2>Congratulations ${cert.internId.name}!</h2>
                <p>We are pleased to inform you that your certificate has been generated and is ready for download.</p>
                <p><strong>Certificate ID:</strong> ${cert.certificateId}</p>
                <p><strong>Type:</strong> ${cert.type}</p>
                <p><strong>Issue Date:</strong> ${cert.issueDate.toDateString()}</p>
                <p>You can download your certificate from the intern portal.</p>
                <p>Best regards,<br>Akrika Technologies Team</p>
            `
        };
        
        await transporter.sendMail(mailOptions);
        
        cert.emailSent = true;
        cert.emailSentDate = new Date();
        await cert.save();
        
        res.json({ message: 'Certificate sent via email successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Message Routes
app.post('/api/messages', authenticateToken, async (req, res) => {
    try {
        const message = new Message({
            ...req.body,
            sender: req.user.userId
        });
        
        await message.save();
        
        // Send emails if messageType includes email
        if (message.messageType === 'email' || message.messageType === 'both') {
            await sendMessageEmails(message);
        }
        
        // TODO: Implement WhatsApp messaging for 'whatsapp' or 'both' types
        
        message.status = 'sent';
        message.sentDate = new Date();
        await message.save();
        
        res.status(201).json({ message: 'Message sent successfully', data: message });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/messages', authenticateToken, async (req, res) => {
    try {
        const messages = await Message.find()
            .populate('sender', 'fullName')
            .sort({ createdAt: -1 });
            
        res.json(messages);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Analytics Routes
app.get('/api/analytics/dashboard', authenticateToken, async (req, res) => {
    try {
        const totalInterns = await Intern.countDocuments();
        const activeInterns = await Intern.countDocuments({ status: 'active' });
        const completedTasks = await Task.countDocuments({ status: 'completed' });
        const certificatesIssued = await Certificate.countDocuments({ status: 'issued' });
        
        const departmentStats = await Intern.aggregate([
            { $group: { _id: '$department', count: { $sum: 1 } } },
            { $sort: { count: -1 } }
        ]);
        
        const taskStatusStats = await Task.aggregate([
            { $group: { _id: '$status', count: { $sum: 1 } } }
        ]);
        
        const monthlyProgress = await Intern.aggregate([
            {
                $group: {
                    _id: { 
                        year: { $year: '$joinDate' },
                        month: { $month: '$joinDate' }
                    },
                    count: { $sum: 1 }
                }
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            { $limit: 6 }
        ]);
        
        res.json({
            totalInterns,
            activeInterns,
            completedTasks,
            certificatesIssued,
            departmentStats,
            taskStatusStats,
            monthlyProgress,
            completionRate: totalInterns > 0 ? Math.round((completedTasks / totalInterns) * 100) : 0,
            avgPerformanceScore: 4.2, // This would be calculated based on actual performance metrics
            avgDuration: 15,
            satisfactionRate: 92
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// File upload endpoint
app.post('/api/upload', authenticateToken, upload.single('file'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        res.json({
            message: 'File uploaded successfully',
            filename: req.file.filename,
            originalName: req.file.originalname,
            url: `/uploads/${req.file.filename}`
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Helper Functions
async function updateInternProgress(internId) {
    try {
        const totalTasks = await Task.countDocuments({ assignedTo: internId });
        const completedTasks = await Task.countDocuments({ 
            assignedTo: internId, 
            status: 'completed' 
        });
        
        const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
        
        await Intern.findByIdAndUpdate(internId, { progress });
    } catch (error) {
        console.error('Error updating intern progress:', error);
    }
}

async function sendMessageEmails(message) {
    try {
        let recipients = [];
        
        for (const recipient of message.recipients) {
            if (recipient.type === 'all') {
                const allInterns = await Intern.find({ status: 'active' }, 'email');
                recipients.push(...allInterns.map(intern => intern.email));
            } else if (recipient.type === 'department') {
                const deptInterns = await Intern.find({ 
                    department: recipient.target,
                    status: 'active' 
                }, 'email');
                recipients.push(...deptInterns.map(intern => intern.email));
            } else if (recipient.type === 'intern') {
                const intern = await Intern.findById(recipient.target, 'email');
                if (intern) recipients.push(intern.email);
            }
        }
        
        const uniqueRecipients = [...new Set(recipients)];
        
        const mailOptions = {
            from: process.env.EMAIL_USER,
            bcc: uniqueRecipients,
            subject: message.subject || 'Message from Akrika Technologies',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #667eea;">Akrika Technologies</h2>
                    <div style="background: #f8f9fa; padding: 20px; border-radius: 10px;">
                        ${message.content.replace(/\n/g, '<br>')}
                    </div>
                    <p style="color: #666; margin-top: 20px;">
                        Best regards,<br>Akrika Technologies Team
                    </p>
                </div>
            `
        };
        
        if (uniqueRecipients.length > 0) {
            await transporter.sendMail(mailOptions);
        }
    } catch (error) {
        console.error('Error sending message emails:', error);
    }
}

// Serve static files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📱 Dashboard available at http://localhost:${PORT}`);
});

module.exports = app;