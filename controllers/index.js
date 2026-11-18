import * as userController from '../controllers/user_controller.js';
import * as adminController from '../controllers/admin_controller.js';
import * as paymentController from '../controllers/payment_controller.js';
import * as ctiController from './cti_members_controller.js';
import * as aiContrller from './ai_controller.js';
import * as aiProjectController from './ai_project_controller.js';
import * as customizeController from './customize_controller.js';

const controller = {
  userController, adminController,paymentController,ctiController,aiContrller,aiProjectController,customizeController
};

export default controller;
