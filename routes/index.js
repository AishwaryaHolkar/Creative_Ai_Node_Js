import express from 'express';
import userRoutes from './user.js';
import paymentRoutes from './payment.js';
import adminRoutes from './admin.js';
import creativeRoutes from './members.js';
import aiProjectRoutes from './ai_project.js';
import imageProviderRoutes from './image_provider.js';
import customizeRoutes from './customize.js';


const router = express.Router();

router.use('/user', userRoutes);
router.use('/payment', paymentRoutes);
router.use('/admin', adminRoutes);
router.use('/creative', creativeRoutes);
router.use('/ai', aiProjectRoutes);
router.use('/image', imageProviderRoutes);
router.use('/edit', customizeRoutes);

export default router;

