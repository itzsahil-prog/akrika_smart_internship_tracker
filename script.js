const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models (you'll need to adjust paths based on your structure)
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/akrika_internship', {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log('✅ Connected to MongoDB');
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    }
};

// Define schemas (copy from server.js)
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
    status: { 
        type: String, 
        enum: ['draft', 'issued', 'revoked'],
        default: 'issued'
    },
    certificateData: {
        internName: String,
        department: String,
        completionDate: Date,
        skills: [String]
    },
    emailSent: { type: Boolean, default: false }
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
const User = mongoose.model('User', userSchema);

// Seed data
const seedUsers = async () => {
    console.log('🔄 Seeding users...');
    
    const users = [
        {
            username: 'admin',
            email: 'admin@akrika.com',
            password: await bcrypt.hash('admin123', 12),
            role: 'admin',
            fullName: 'System Administrator',
            department: 'IT'
        },
        {
            username: 'hr_manager',
            email: 'hr@akrika.com',
            password: await bcrypt.hash('hr123', 12),
            role: 'hr',
            fullName: 'HR Manager',
            department: 'Human Resources'
        },
        {
            username: 'web_mentor',
            email: 'webmentor@akrika.com',
            password: await bcrypt.hash('mentor123', 12),
            role: 'mentor',
            fullName: 'Web Development Mentor',
            department: 'web-development'
        },
        {
            username: 'ui_mentor',
            email: 'uimentor@akrika.com',
            password: await bcrypt.hash('mentor123', 12),
            role: 'mentor',
            fullName: 'UI/UX Design Mentor',
            department: 'ui-ux'
        }
    ];

    await User.deleteMany({});
    const createdUsers = await User.insertMany(users);
    console.log(`✅ ${createdUsers.length} users created`);
    return createdUsers;
};

const seedInterns = async (mentors) => {
    console.log('🔄 Seeding interns...');
    
    const interns = [
        {
            name: 'John Doe',
            email: 'john.doe@email.com',
            phone: '+91-9876543210',
            university: 'Delhi University',
            department: 'web-development',
            level: 'beginner',
            skills: ['HTML', 'CSS', 'JavaScript', 'React'],
            expectations: 'Learn modern web development technologies and gain practical experience',
            progress: 65,
            status: 'active',
            joinDate: new Date('2024-01-15'),
            mentorId: mentors.find(m => m.department === 'web-development')?._id
        },
        {
            name: 'Jane Smith',
            email: 'jane.smith@email.com',
            phone: '+91-9876543211',
            university: 'Mumbai University',
            department: 'ui-ux',
            level: 'intermediate',
            skills: ['Figma', 'Adobe XD', 'Photoshop', 'User Research'],
            expectations: 'Improve design skills and work on real client projects',
            progress: 80,
            status: 'active',
            joinDate: new Date('2024-01-10'),
            mentorId: mentors.find(m => m.department === 'ui-ux')?._id
        },
        {
            name: 'Rajesh Kumar',
            email: 'rajesh.kumar@email.com',
            phone: '+91-9876543212',
            university: 'IIT Delhi',
            department: 'data-science',
            level: 'advanced',
            skills: ['Python', 'Machine Learning', 'TensorFlow', 'SQL', 'R'],
            expectations: 'Work on advanced ML projects and contribute to research',
            progress: 45,
            status: 'active',
            joinDate: new Date('2024-02-01')
        },
        {
            name: 'Priya Sharma',
            email: 'priya.sharma@email.com',
            phone: '+91-9876543213',
            university: 'Bangalore University',
            department: 'mobile-development',
            level: 'beginner',
            skills: ['Flutter', 'Dart', 'Android', 'Firebase'],
            expectations: 'Learn mobile app development and publish apps',
            progress: 30,
            status: 'active',
            joinDate: new Date('2024-02-15')
        },
        {
            name: 'Amit Patel',
            email: 'amit.patel@email.com',
            phone: '+91-9876543214',
            university: 'Gujarat University',
            department: 'digital-marketing',
            level: 'intermediate',
            skills: ['SEO', 'Google Ads', 'Social Media Marketing', 'Analytics'],
            expectations: 'Master digital marketing strategies and analytics',
            progress: 90,
            status: 'completed',
            joinDate: new Date('2023-11-01'),
            completionDate: new Date('2024-01-30')
        },
        {
            name: 'Sneha Reddy',
            email: 'sneha.reddy@email.com',
            phone: '+91-9876543215',
            university: 'Hyderabad University',
            department: 'web-development',
            level: 'intermediate',
            skills: ['Node.js', 'Express', 'MongoDB', 'REST APIs'],
            expectations: 'Become full-stack developer',
            progress: 55,
            status: 'active',
            joinDate: new Date('2024-01-20'),
            mentorId: mentors.find(m => m.department === 'web-development')?._id
        }
    ];

    await Intern.deleteMany({});
    const createdInterns = await Intern.insertMany(interns);
    console.log(`✅ ${createdInterns.length} interns created`);
    return createdInterns;
};

const seedTasks = async (interns, users) => {
    console.log('🔄 Seeding tasks...');
    
    const admin = users.find(u => u.role === 'admin');
    const webMentor = users.find(u => u.department === 'web-development');
    const uiMentor = users.find(u => u.department === 'ui-ux');
    
    const tasks = [
        {
            title: 'Create Landing Page',
            description: 'Design and develop a responsive landing page for a client project using HTML, CSS, and JavaScript',
            assignedTo: interns.find(i => i.name === 'John Doe')?._id,
            assignedBy: webMentor?._id,
            department: 'web-development',
            dueDate: new Date('2024-03-15'),
            priority: 'high',
            status: 'in-progress'
        },
        {
            title: 'User Interface Design',
            description: 'Create mockups and prototypes for mobile application interface',
            assignedTo: interns.find(i => i.name === 'Jane Smith')?._id,
            assignedBy: uiMentor?._id,
            department: 'ui-ux',
            dueDate: new Date('2024-03-20'),
            priority: 'medium',
            status: 'completed',
            completedDate: new Date('2024-03-18')
        },
        {
            title: 'Data Analysis Project',
            description: 'Analyze customer data and create insights dashboard',
            assignedTo: interns.find(i => i.name === 'Rajesh Kumar')?._id,
            assignedBy: admin?._id,
            department: 'data-science',
            dueDate: new Date('2024-04-01'),
            priority: 'high',
            status: 'pending'
        },
        {
            title: 'Mobile App Development',
            description: 'Develop a Flutter app with basic CRUD operations',
            assignedTo: interns.find(i => i.name === 'Priya Sharma')?._id,
            assignedBy: admin?._id,
            department: 'mobile-development',
            dueDate: new Date('2024-03-25'),
            priority: 'medium',
            status: 'in-progress'
        },
        {
            title: 'SEO Campaign Analysis',
            description: 'Analyze and optimize SEO campaign performance',
            assignedTo: interns.find(i => i.name === 'Amit Patel')?._id,
            assignedBy: admin?._id,
            department: 'digital-marketing',
            dueDate: new Date('2024-01-25'),
            priority: 'low',
            status: 'completed',
            completedDate: new Date('2024-01-24')
        },
        {
            title: 'API Development',
            description: 'Create RESTful APIs for the internship management system',
            assignedTo: interns.find(i => i.name === 'Sneha Reddy')?._id,
            assignedBy: webMentor?._id,
            department: 'web-development',
            dueDate: new Date('2024-03-30'),
            priority: 'high',
            status: 'in-progress'
        }
    ];

    await Task.deleteMany({});
    const createdTasks = await Task.insertMany(tasks.filter(task => task.assignedTo));
    console.log(`✅ ${createdTasks.length} tasks created`);
    return createdTasks;
};

const seedCertificates = async (interns) => {
    console.log('🔄 Seeding certificates...');
    
    const certificates = [
        {
            internId: interns.find(i => i.name === 'Amit Patel')?._id,
            certificateId: 'AKRIKA-2024-001',
            type: 'completion',
            issueDate: new Date('2024-02-01'),
            status: 'issued',
            certificateData: {
                internName: 'Amit Patel',
                department: 'digital-marketing',
                completionDate: new Date('2024-01-30'),
                skills: ['SEO', 'Google Ads', 'Social Media Marketing', 'Analytics']
            },
            emailSent: true
        },
        {
            internId: interns.find(i => i.name === 'Jane Smith')?._id,
            certificateId: 'AKRIKA-2024-002',
            type: 'excellence',
            issueDate: new Date('2024-02-15'),
            status: 'issued',
            certificateData: {
                internName: 'Jane Smith',
                department: 'ui-ux',
                completionDate: new Date('2024-02-15'),
                skills: ['Figma', 'Adobe XD', 'Photoshop', 'User Research']
            },
            emailSent: false
        }
    ];

    await Certificate.deleteMany({});
    const createdCertificates = await Certificate.insertMany(certificates.filter(cert => cert.internId));
    console.log(`✅ ${createdCertificates.length} certificates created`);
    return createdCertificates;
};

// Main seeding function
const seedDatabase = async () => {
    try {
        console.log('🚀 Starting database seeding...');
        
        await connectDB();
        
        const users = await seedUsers();
        const interns = await seedInterns(users);
        const tasks = await seedTasks(interns, users);
        const certificates = await seedCertificates(interns);
        
        console.log('\n🎉 Database seeding completed successfully!');
        console.log(`👥 Users: ${users.length}`);
        console.log(`🎓 Interns: ${interns.length}`);
        console.log(`✅ Tasks: ${tasks.length}`);
        console.log(`🏆 Certificates: ${certificates.length}`);
        
        console.log('\n📝 Login Credentials:');
        console.log('Admin: admin@akrika.com / admin123');
        console.log('HR: hr@akrika.com / hr123');
        console.log('Web Mentor: webmentor@akrika.com / mentor123');
        console.log('UI Mentor: uimentor@akrika.com / mentor123');
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding database:', error);
        process.exit(1);
    }
};

// Run seeding if this file is executed directly
if (require.main === module) {
    seedDatabase();
}

module.exports = {
    seedDatabase,
    seedUsers,
    seedInterns,
    seedTasks,
    seedCertificates
};