import express from "express";
import controller from "../controllers/index.js";
import { validate } from "../middleware/validate.js";
import chatbotUpload from "../middleware/chatbotUpload.js";
import {
  userSignUp,
  userSignIn,
  emailVallidation,
  passwordVallidate,
  passwordChange,
  getFreeDemoVallidations,
  tellAboutUsVallidations,
  scheduledDateAndTimeVallidations,
  billingFormValidation,
  handleValidationErrors,
} from "../vallidation/userVallidation.js";
import { userValidators } from "../validators/userValidators.js";
import { authenticateUser } from "../middleware/userAuth.js";
import { createUploader } from "../middleware/upload.js";
const uploadClientLogo = createUploader("clientLogo", 1, "logoImg", false);
const fieldsConfig = [
  { name: "logoImg", maxCount: 1 },
  { name: "backgroundImage", maxCount: 1 },
  { name: "multiple_files", maxCount: 10 },
];
const uploadProfileImage = createUploader(
  "profile_image",
  1,
  "profile_image",
  false,
);
const app = express();

app.get("/generate/:id", controller.userController.getPreview);

app.post(
  "/signUp",
  userSignUp,
  handleValidationErrors,
  controller.userController.userSignUp,
);
app.post(
  "/signIn",
  userSignIn,
  handleValidationErrors,
  controller.userController.userSignIn,
);
app.post(
  "/forgotPassword",
  emailVallidation,
  handleValidationErrors,
  controller.userController.forgotPassword,
);
app.get("/verifyPassword", controller.userController.verifyPassword);
app.post(
  "/changeForgotPassword",
  passwordVallidate,
  handleValidationErrors,
  controller.userController.changeForgotPassword,
);
app.get("/changeForgotPassword", (req, res) => {
  res.redirect("https://creativethoughts.ai/tool/");
});
app.post(
  "/changePassword",
  authenticateUser,
  passwordChange,
  handleValidationErrors,
  controller.userController.changePasswordFn,
);

app.get(
  "/fetchAllProjects",
  authenticateUser,
  controller.userController.fetchAllProjects,
);
app.post("/getFreeDemo", controller.userController.getFreeDemo);
app.get("/fetchUsersFreeDemo", controller.userController.fetchFreeDemo);
app.post(
  "/tellUsAbout",
  tellAboutUsVallidations,
  handleValidationErrors,
  controller.userController.tellUsAbout,
);
app.post(
  "/scheduledDateAndTime",
  scheduledDateAndTimeVallidations,
  handleValidationErrors,
  controller.userController.scheduledDateAndTime,
);
app.get(
  "/fetchProjectDetailedById",
  authenticateUser,
  controller.userController.fetchProjectDetailedById,
);

app.post(
  "/addProjectNameAndLogo",
  authenticateUser,
  uploadClientLogo,
  controller.userController.addProjectNameAndLogo,
);

app.get(
  "/fetchClientInquries",
  authenticateUser,
  controller.userController.fetchClientInquries,
);
app.post(
  "/addClientPaymentPlan",
  authenticateUser,
  controller.userController.addClientPaymentPlan,
);

app.get(
  "/fetchClientAllProjects",
  authenticateUser,
  controller.userController.fetchClientAllProjects,
);
app.get(
  "/sendClientEnquiryEmail",
  authenticateUser,
  controller.userController.sendClientEnquiryEmail,
);
app.post("/googleLogin", controller.userController.googleLogin);
app.post("/facebookLogin", controller.userController.facebookLogin);
app.post("/appleLogin", controller.userController.appleLogin);
// app.post('/sendOtp', controller.userController.sendOtp);
app.post(
  "/userSignUpPhoneNumber",
  controller.userController.userSignUpPhoneNumber,
);
app.post("/verifyOtp", controller.userController.verifyOtp);
app.post("/verifyEmailOtp", controller.userController.verifyEmailOtp);
app.post("/sendOtpNumber", controller.userController.sendOtpNumber);
app.get(
  "/getUserProfile",
  authenticateUser,
  controller.userController.getUserProfile,
);
app.post(
  "/updateUserProfile",
  authenticateUser,
  uploadProfileImage,
  controller.userController.updateUserProfile,
);
app.post(
  "/sendOtpNumberProfile",
  authenticateUser,
  uploadProfileImage,
  controller.userController.sendOtpNumberProfile,
);
app.post(
  "/verifyOtpNumberProfile",
  authenticateUser,
  uploadProfileImage,
  controller.userController.verifyOtpNumberProfile,
);
app.post(
  "/updateProfileImage",
  authenticateUser,
  uploadProfileImage,
  controller.userController.updateProfileImage,
);
app.post(
  "/sendProfileOTPEmail",
  authenticateUser,
  controller.userController.sendProfileOTPEmail,
);

app.get(
  "/updateProfileVisited",
  authenticateUser,
  controller.userController.updateProfileVisited,
);


app.get(
  "/discardProject",
  authenticateUser,
  controller.userController.deleteClientBuidlerTemplate,
);
app.get("/getBlogs", controller.userController.getAllBlogs);
app.get("/getBlogById", controller.userController.getBlogById);
app.get("/get-all-aimodel", controller.userController.getAllAIModels);
app.get("/getBillingDetails", controller.userController.getBillingById);
app.get(
  "/sendBuildcardDraftReminders",
  controller.userController.sendBuildcardDraftReminders,
);
app.get(
  "/sendUserInactivityReminders",
  controller.userController.sendUserInactivityReminders,
);
app.get(
  "/sendFreeCreditsUnusedReminders",
  controller.userController.sendFreeCreditsUnusedReminders,
);

app.post(
  "/buildReactPreview",
  authenticateUser,
  controller.userController.buildReactPreview,
);
app.post(
  "/templateSave",
  authenticateUser,
  controller.userController.templateSave,
);
app.post(
  "/deleteUserTemplate",
  authenticateUser,
  controller.userController.deleteUserTemplate,
);
app.get(
  "/getMySubscription",
  authenticateUser,
  controller.userController.getMySubscription,
);
app.post(
  "/getUserTemplates",
  authenticateUser,
  controller.userController.getUserTemplates,
);
app.get(
  "/cancelSubscription",
  authenticateUser,
  controller.userController.cancelSubscription,
);

app.get("/getAllPlans", controller.userController.getAllPlans);
app.get(
  "/getCreditBalance",
  authenticateUser,
  controller.userController.getCreditBalance,
);
app.get(
  "/getCreditHistory",
  authenticateUser,
  controller.userController.getCreditHistory,
);
app.post(
  "/getClientProjectDetails",
  authenticateUser,
  controller.userController.getClientProjectDetails,
);
app.post(
  "/tempalteDeployed",
  authenticateUser,
  validate(userValidators.deployTemplate),
  controller.userController.tempalteDeployed,
);

app.post(
  "/generateInquiry",
  authenticateUser,
  controller.userController.generateInquiry,
);
app.post(
  "/projectRemovedHeader",
  authenticateUser,
  controller.userController.projectRemovedHeader,
);
app.post(
  "/requestProjectCallback",
  authenticateUser,
  controller.userController.requestProjectCallback,
);
// app.post('/verifyOtp', controller.userController.verifyOtp);

// -------------------------------------------add fund to using paypal----------------------------------------------//

// app.post('/createPayPalPayment', controller.userController.createPayPalPayment );
// app.post('/paymentPayUsingCardDetails', controller.userController.paymentPayUsingCardDetails );
// app.get('/amountAddSuccessful', controller.userController.amountAddSuccessful);
// app.get('/amountCancelled', controller.userController.amountCancelled);

// ai controller starts --------->>

app.get(
  "/generateProjectEmbeddings",
  controller.aiContrller.generateProjectEmbeddings,
);
app.get(
  "/generateFeatureEmbeddings",
  controller.aiContrller.generateFeatureEmbeddings,
);
app.post(
  "/projectSuggestions",
  authenticateUser,
  controller.aiContrller.projectSuggestions,
);
app.post(
  "/gatherUserInput",
  authenticateUser,
  controller.aiContrller.gatherUserInput,
);

// Feedback form API (churn survey & satisfaction survey)
app.post( "/feedback", authenticateUser, controller.userController.submitUserFeedback );
app.post( "/userGuideSeen", authenticateUser, controller.userController.userGuideSeen );


app.post("/createCustomDomain", authenticateUser, controller.userController.createCustomDomain );
app.post("/verifyCustomDomain", authenticateUser, controller.userController.verifyCustomDomain );
app.post("/getCustomDomain", authenticateUser, controller.userController.getCustomDomain );
app.post("/userProjectSeen", authenticateUser, controller.userController.userProjectSeen );
app.post("/chat/:conversationId/assets", chatbotUpload.array("files", 20), authenticateUser, controller.userController.uploadChatbotAssets );




export default app;
