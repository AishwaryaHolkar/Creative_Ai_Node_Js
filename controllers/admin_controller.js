import dotenv from 'dotenv';
import Msg from '../utils/message.js';
import baseurl from '../config/path.js';
import path from 'path';
import handlebars from 'handlebars';
import fs from 'fs/promises';
import localStorage from 'localStorage';
import bcrypt from 'bcrypt';
import { sendEmail, sendForgotPasswordEmail, sendDailyExportEmail } from '../utils/emailService.js';
import { handleError, handleSuccess } from '../utils/responseHandler.js';

import { getData, getDataPagination, getSelectedColumn, insertData, updateData, deleteData,fetchCount, getSecureData } from '../models/common.js';
import {
    fetchAdminById,
    isAdminExistsOrNot,
    fetchAdminByToken,
    updateAdminToken,
    updateAdminPassword,
    changePassword,
    fetchAllUsers, addProjectSubfeatures,fetchUsersByDate,getRevenueStats,getYearlyMonthlyRevenue,getUserProjects,getUserProjectsById,
    fetchUsersAllBillingInfo, getProjectsFeaturesById, getSubFeatureByFId, getFeatureNameBySubFeature, fetchProjectsFeaturesSubfeatures,fetchAllUsersAdmin,
    fetchAllUserSubscriptionsAdmin,fetchUserSubscriptionsByUserIdAdmin,fetchUserSubscriptionDetailByIdAdmin,
    getAdminDashboardOverview, getAdminDashboardDeepDive, fetchUserDetailsByIdAdmin, fetchBuildsByAdmin, fetchDeployRequestsByAdmin, fetchCallbackRequestsByAdmin, fetchUsageCreditsByAdmin, fetchSubscriptionsBillingByAdmin,
    fetchErrorsFailuresByAdmin, exportUsersProjectsData, fetchUserFeedbacksByAdmin

} from '../models/admin.model.js';
import {
    randomStringAsBase64Url, authenticateUser,
    hashPassword, sendHtmlResponse, comparePassword

} from '../utils/user_helper.js';

dotenv.config();
import { fileURLToPath } from 'url';
import { get } from 'http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


export const adminSignIn = async (req, res) => {
    try {
        const { email, password } = req.body;
        const userData = await isAdminExistsOrNot(email);
        return authenticateUser(res, email, password, userData);
    } catch (error) {
        console.error(error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        const data = await isAdminExistsOrNot(email);
        if (data.length > 0) {
            const genToken = await randomStringAsBase64Url(20);
            await updateAdminToken(genToken, email);
            const result = await isAdminExistsOrNot(email);
            let token = result[0].genToken;
            if (!result.error) {
                const resetLink = `${baseurl}/api/admin/verifyPassword?token=${encodeURIComponent(token)}`;
                const context = {
                    href_url: resetLink,
                    msg: Msg.passwordResetLink
                };
                const projectRoot = path.resolve(__dirname, "../");
                const emailTemplatePath = path.join(projectRoot, "views", "forget_template.handlebars");
                const templateSource = await fs.readFile(emailTemplatePath, "utf-8");
                const template = handlebars.compile(templateSource);
                const emailHtml = template(context);
                const emailOptions = {
                    to: email,
                    subject: Msg.passwordResetSubject,
                    html: emailHtml,
                };
                await sendForgotPasswordEmail(emailOptions);
                return handleSuccess(res, 200, `${Msg.passwordResetLinkSentSuccesfully}${email}.`);
            }
        } else {
            return handleError(res, 400, Msg.emailNotFound, []);
        }
    } catch (error) {
        console.error(error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const verifyPassword = async (req, res) => {
    try {
        const id = req.query.token;
        if (!id) {
            return res.status(400).send(Msg.invalidLink);
        } else {
            const result = await fetchAdminByToken(id);

            const token = result[0]?.genToken;
            if (result.length !== 0) {
                localStorage.setItem("vertoken", JSON.stringify(token));
                res.render(path.join(__dirname, "../views/", "adminForgotPassword.ejs"), {
                    msg: "",
                });
            } else {
                res.render(path.join(__dirname, "../views/", "adminForgotPassword.ejs"), {
                    msg: "",
                });
            }
        }
    } catch (err) {
        console.log(err);
        return sendHtmlResponse(res, 404, Msg.pageNotFound);
    }
};

export const changeForgotPassword = async (req, res) => {
    try {
        const { password, confirm_password } = req.body;
        const token = JSON.parse(localStorage.getItem("vertoken"));
        if (password == confirm_password) {
            const data = await fetchAdminByToken(token);


            if (data.length !== 0) {
                const hash = await bcrypt.hash(password, 12);
                const result2 = await updateAdminPassword(hash, token);
                if (result2) {
                    res.sendFile(path.join(__dirname, "../views/adminMessage.html"), {
                        msg: "",
                    });
                } else {
                    res.render(path.join(__dirname, "../views/", "adminForgotPassword.ejs"), {
                        msg: "Internal Error Occured, Please contact Support.",
                    });
                }
            } else {
                res.render(path.join(__dirname, "../views/", "sessionExpire.ejs"), {
                    msg: "your session is expired",
                });
            }
        } else {
            res.render(path.join(__dirname, "../views/", "adminForgotPassword.ejs"), {
                msg: "Password and Confirm Password do not match",
            });
        }
    } catch (error) {
        res.render(path.join(__dirname, "../view/", "adminForgotPassword.ejs"), {
            msg: "Internal server error",
        });
    }
};

export const changePasswordFn = async (req, res) => {
    try {
        let {
            old_password,
            new_password,
            confirm_password
        } = req.body
        let { id } = req.user
        const data = await fetchAdminById(id);

        if (data.length > 0) {
            const match = await comparePassword(old_password, data[0].password);
            if (match) {
                if (new_password == confirm_password) {
                    const hash = await hashPassword(confirm_password);
                    let result = await changePassword(hash, id)
                    if (result.affectedRows) {
                        return handleSuccess(res, 200, Msg.passwordChanged);
                    } else {
                        return handleError(res, 400, Msg.passwordNotChanged);
                    }
                } else {
                    return handleError(res, 400, Msg.passwordsDoNotMatch);
                }
            } else {
                return handleError(res, 400, Msg.currentPasswordIncorrect, []);
            }
        } else {
            return handleError(res, 400, Msg.dataNotFound, []);
        }
    } catch (error) {
        console.error(error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchAllUsersByAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = "",
            signup_from = "",
            signup_to = "",
            plan = "",
            status = "",
            testingData = "",
        } = req.query;

        const includeTestingData = String(testingData || req.query.includeTestingData || "").trim().toLowerCase() === "true";

        const result = await fetchAllUsersAdmin({
            page,
            limit,
            search,
            signup_from: signup_from || req.query.signupFrom || req.query.from || "",
            signup_to: signup_to || req.query.signupTo || req.query.to || "",
            plan: plan || req.query.plan_key || req.query.planName || "",
            status,
            includeTestingData,
        });
      
        return handleSuccess(res, 200, Msg.dataFoundSuccessful, result.rows, result.total);
    } catch (err) {
        console.log(err);
        return sendHtmlResponse(res, 404, Msg.pageNotFound);
    }
};

export const fetchAllUserSubscriptionsByAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            user_id = null,
            status = "",
            plan_key = "",
        } = req.query;

        const result = await fetchAllUserSubscriptionsAdmin({
            page,
            limit,
            search,
            userId: user_id,
            status,
            planKey: plan_key,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchUserSubscriptionsByUserIdForAdmin = async (req, res) => {
    try {
        const userId = Number.parseInt(req.query.user_id || req.params.user_id, 10);
        if (!Number.isInteger(userId) || userId <= 0) {
            return handleError(res, 400, "Valid user_id is required");
        }

        const rows = await fetchUserSubscriptionsByUserIdAdmin(userId);
        if (!rows.length) {
            return handleSuccess(res, 200, Msg.dataNotFound, []);
        }

        return handleSuccess(res, 200, Msg.dataFoundSuccessful, rows);
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchUserSubscriptionDetailByIdForAdmin = async (req, res) => {
    try {
        const subscriptionRowId = Number.parseInt(
            req.query.subscription_row_id || req.params.subscription_row_id || req.query.id || req.params.id,
            10,
        );

        if (!Number.isInteger(subscriptionRowId) || subscriptionRowId <= 0) {
            return handleError(res, 400, "Valid subscription_row_id is required");
        }

        const row = await fetchUserSubscriptionDetailByIdAdmin(subscriptionRowId);
        if (!row) {
            return handleSuccess(res, 200, Msg.dataNotFound, null);
        }

        return handleSuccess(res, 200, Msg.dataFoundSuccessful, row);
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchProjectsByUserId = async (req, res) => {
    try {
        const userId = req.query.id;
        const result = await getData('tbl_clientlnqueries', `WHERE userId = ${userId}`);
        return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
    } catch (err) {
        console.log(err);
        return sendHtmlResponse(res, 404, Msg.pageNotFound);
    }
};

export const fetchUserDetailsByIdForAdmin = async (req, res) => {
    try {
        const userId = Number.parseInt(req.query.user_id || req.params.user_id || req.query.id || req.params.id, 10);
        if (!Number.isInteger(userId) || userId <= 0) {
            return handleError(res, 400, "Valid user_id is required");
        }

        const result = await fetchUserDetailsByIdAdmin(userId);
        if (!result) {
            return handleSuccess(res, 200, Msg.dataNotFound, null);
        }

        return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};
export const fetchProjectsByUser = async (req, res) => {
    try {
  
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const filters = {
        search: req.query.search || "",
        user:
            req.query.user ||
            req.query.user_name ||
            req.query.userName ||
            "",
        build_status: req.query.build_status || req.query.status || req.query.project_status || "",
        created_from:
            req.query.created_from ||
            req.query.createdFrom ||
            req.query.from ||
            "",
        created_to:
            req.query.created_to ||
            req.query.createdTo ||
            req.query.to ||
            "",
      };

      const result = await getUserProjects(page, limit, filters);

      return handleSuccess(res, 200, Msg.dataFoundSuccessful, result.projects, result.total);
  
    } catch (err) {
      console.log(err);
       return handleError(res, 500, Msg.internalServerError);
    }
  };

export const fetchBuildsForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            from = "",
            to = "",
            status = "",
            project = "",
        } = req.query;

        const result = await fetchBuildsByAdmin({
            page,
            limit,
            search,
            from,
            to,
            status,
            project,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchDeployRequestsForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            requested_from = "",
            requested_to = "",
            status = "",
            user = "",
        } = req.query;

        const result = await fetchDeployRequestsByAdmin({
            page,
            limit,
            search,
            requested_from,
            requested_to,
            status,
            user,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchCallbackRequestsForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            request_from = "",
            request_to = "",
            priority = "",
            status = "",
        } = req.query;

        const result = await fetchCallbackRequestsByAdmin({
            page,
            limit,
            search,
            request_from,
            request_to,
            priority,
            status,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchUsageCreditsForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            usage_from = "",
            usage_to = "",
            plan = "",
            credit_range = "",
        } = req.query;

        const result = await fetchUsageCreditsByAdmin({
            page,
            limit,
            search,
            usage_from,
            usage_to,
            plan,
            credit_range,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchSubscriptionsBillingForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            billing_from = "",
            billing_to = "",
            plan = "",
            cycle = "",
        } = req.query;

        const result = await fetchSubscriptionsBillingByAdmin({
            page,
            limit,
            search,
            billing_from,
            billing_to,
            plan,
            cycle,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchErrorsFailuresForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            error_from = "",
            error_to = "",
            error_type = "",
            severity = "",
        } = req.query;

        const result = await fetchErrorsFailuresByAdmin({
            page,
            limit,
            search,
            error_from,
            error_to,
            error_type,
            severity,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.log(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const fetchTemplateByInquieryId = async (req, res) => {
    try {
  
     const inquieryId = req.query.inquieryId;

     const result = await getUserProjectsById(inquieryId);
      return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
  
    } catch (err) {
      console.log(err);
      return sendHtmlResponse(res, 404, Msg.pageNotFound);
    }
  };

export const fetchAllBillingInfo = async (req, res) => {
    try {
        const result = await fetchUsersAllBillingInfo();
        if (result.length === 0) {
            return handleError(res, 400, Msg.dataNotFound, []);
        }
        result.map((item) => {
            return item.billingInfo = JSON.parse(item.billingInfo)
        })
        return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
    } catch (err) {
        console.log(err);
        return sendHtmlResponse(res, 404, Msg.pageNotFound);
    }
};

export const fetchBuilderProjects = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const searchKey = req.query.search || '';

        const result = await getDataPagination('builder_projects', '', {
            page,
            limit,
            searchKey,
            searchColumn: 'projectName',  // change this if needed
            orderBy: 'createdAt DESC'
        });


        if (result.data.length === 0) {
            return handleError(res, 400, Msg.dataNotFound, []);
        }

        const projectIds = result.data.map((project) => project.id).filter(Boolean);
        let liveUrlByProjectId = {};

        if (projectIds.length > 0) {
            const placeholders = projectIds.map(() => '?').join(', ');
            const liveBuildRows = await getSecureData(
                'builder_projects_react_build',
                `WHERE variation_no = ? AND project_id IN (${placeholders}) ORDER BY id DESC`,
                [1, ...projectIds]
            );

            liveUrlByProjectId = liveBuildRows.reduce((acc, row) => {
                if (!acc[row.project_id]) {
                    acc[row.project_id] = row.url || null;
                }
                return acc;
            }, {});
        }

        const projectsWithLiveUrl = result.data.map((project) => ({
            ...project,
            liveUrl: liveUrlByProjectId[project.id] || null
        }));

        return handleSuccess(res, 200, Msg.dataFoundSuccessful, projectsWithLiveUrl, result.pagination.total);
    } catch (err) {
        console.log(err);
        return handleError(res, 404, Msg.pageNotFound);
    }
};



export const fetchFeaturesByProjectId = async (req, res) => {
    try {

        const projectId = req.query.projectId;
        const page = parseInt(req.query.page);
        const limit = parseInt(req.query.limit);

        if (!projectId) {
            return handleError(res, 400, "projectId is required", []);
        }
        let result
        if (!page || !limit) {
            result = await fetchProjectsFeaturesSubfeatures(projectId);
        } else {
            result = await getProjectsFeaturesById(projectId, page, limit);

        }


        if (result.length === 0) {
            return handleError(res, 400, Msg.dataNotFound, []);
        }

        if (!page || !limit) {
            return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
        } else {
            return handleSuccess(res, 200, Msg.dataFoundSuccessful, result[0].features, result[0].pagination.total[0].total);

        }
    } catch (err) {
        console.log(err);
        return handleError(res, 404, Msg.pageNotFound);
    }
};
export const getAllFeatures = async (req, res) => {
    try {
        const page = parseInt(req.query.page)
        const limit = parseInt(req.query.limit)
        const searchKey = req.query.search

        const getFeatures = await getDataPagination('builder_features', '', { page, limit, searchKey, searchColumn: 'featuresName' });

        if (getFeatures.data.length === 0) {
            return handleError(res, 404, "No features found", []);
        }

        const featureIds = getFeatures.data.map(f => f.id);
        // Single query to get all subfeatures
        const subFeatures = await getSubFeatureByFId(featureIds);

        // Group subfeatures by featureId
        const groupedSubFeatures = {};
        subFeatures.forEach(sub => {
            if (!groupedSubFeatures[sub.featureId]) {
                groupedSubFeatures[sub.featureId] = [];
            }
            groupedSubFeatures[sub.featureId].push(sub);
        });

        // Attach grouped subfeatures to each feature
        getFeatures.data.forEach(feature => {
            feature.subFeatures = groupedSubFeatures[feature.id] || [];
        });

        return handleSuccess(
            res,
            200,
            "Features with subfeatures fetched",
            getFeatures.data,
            getFeatures.pagination ? getFeatures.pagination.total : 0
        );

    } catch (err) {
        console.log(err);
        return handleError(res, 500, "Server error");
    }
};


export const addFeature = async (req, res) => {
    try {
        const { featureName } = req.body;

        if (!featureName) {
            return handleError(res, 400, "Feature name is required");
        }

        // Check if feature name already exists
        const existingFeature = await getData('builder_features', `WHERE featuresName = '${featureName}'`);

        if (existingFeature.length > 0) {
            return handleError(res, 400, "Feature name already exists");
        }
        const result = await insertData("builder_features", { featuresName: featureName });

        return handleSuccess(res, 200, "Feature added successfully", result);
    } catch (err) {
        console.error(err);
        return handleError(res, 500, "Server error");
    }
};

export const getSubfeaturesByFeatureId = async (req, res) => {
    try {
        const featureId = req.query.featureId;
        const page = parseInt(req.query.page)
        const limit = parseInt(req.query.limit)
        if (!featureId) {
            return handleError(res, 400, "Feature ID is required");
        }

        const getFeatures = await getDataPagination('builder_subfeatures', `WHERE featureId = ${featureId}`, { page, limit });

        if (getFeatures.data.length === 0) {
            return handleError(res, 404, "No features found", []);
        }

        return handleSuccess(res, 200, "Features with subfeatures fetched", getFeatures.data, getFeatures.pagination ? getFeatures.pagination.total : 0);
    } catch (err) {
        console.error(err);
        return handleError(res, 500, "Server error");
    }
};


export const addSubFeature = async (req, res) => {
    try {
        const { subFeatureName, featureId, estimatedTime } = req.body;

        if (!subFeatureName || !featureId) {
            return handleError(res, 400, "Sub feature name is required");
        }
        if (!estimatedTime) {
            return handleError(res, 400, "Estimated time is required");
        }

        // Check if feature name already exists
        const existingFeature = await getFeatureNameBySubFeature(subFeatureName, featureId);

        if (existingFeature.length > 0) {
            return handleError(res, 400, `This Subfeature already exists in ${existingFeature[0].featuresName} feature`);
        }
        const result = await insertData("builder_subfeatures", { featureId: featureId, subFeaturesName: subFeatureName, estimated_time: estimatedTime });

        return handleSuccess(res, 200, "Subfeature added successfully", result);
    } catch (err) {
        console.error(err);
        return handleError(res, 500, "Server error");
    }
};

export const deleteSubFeature = async (req, res) => {
    try {
        const { id } = req.query;

        if (!id) {
            return handleError(res, 400, "Id is required");
        }

        // Check if feature name already exists
        const deleteSubFeatureResult = await deleteData('builder_subfeatures', `WHERE id = '${id}'`);
        const deleteMapping = await deleteData('project_subfeatures_mapping', `WHERE subFeatureId = '${id}'`);

        if (deleteSubFeatureResult.affectedRows === 0) {
            return handleError(res, 400, "Subfeature not found");
        }

        return handleSuccess(res, 200, "Subfeature deleted successfully", deleteSubFeatureResult);
    } catch (err) {
        console.error(err);
        return handleError(res, 500, "Server error");
    }
};

export const insertProjectSubFeatures = async (req, res) => {
    try {
        const { projectId, featureData } = req.body;

        if (!projectId || !Array.isArray(featureData) || featureData.length === 0) {
            return handleError(res, 400, "projectId and featureData[] are required", []);
        }

        await deleteData('project_subfeatures_mapping', `WHERE projectId = ${projectId}`);


        // Step 2: Convert featureData to values array
        const values = [];

        featureData.forEach(item => {
            const { featureId, subFeatureIds } = item;
            if (Array.isArray(subFeatureIds) && subFeatureIds.length > 0) {
                subFeatureIds.forEach(subFeatureId => {
                    values.push([projectId, featureId, subFeatureId]);
                });
            }
        });

        // Step 3: Insert new values
        if (values.length > 0) {
            await addProjectSubfeatures(values);
        }

        return handleSuccess(res, 200, "Subfeatures mapped to project successfully", {
            projectId,
        });

    } catch (err) {
        console.error(err);
        return handleError(res, 500, "Server error while mapping subfeatures");
    }
};

export const updateBuilderProjects = async (req, res) => {
    try {
        const { projectId, subFeatureIds } = req.body;

        if (!projectId || !Array.isArray(subFeatureIds) || subFeatureIds.length === 0) {
            return handleError(res, 400, "projectId and subFeatureIds[] are required", []);
        }

        const values = subFeatureIds.map(subFeatureId => [projectId, subFeatureId]);

        await addProjectSubfeatures(values);

        return handleSuccess(res, 200, "Subfeatures mapped to project successfully", {
            projectId,
            subFeatureCount: subFeatureIds.length
        });

    } catch (err) {
        console.error(err);
        return handleError(res, 500, "Server error while mapping subfeatures");
    }
};

export const updateProjects = async (req, res) => {
    try {
        const { projectId, projectName, description } = req.body;

        const existing = await getData(
            "builder_projects",
            ["projectImage"],
            `WHERE id = ${projectId}`
        );

        if (!existing || existing.length === 0) {
            return handleError(res, 404, "Project not found");
        }

        let projectImageUrl = existing[0].projectImage;

        if (req.file) {
            projectImageUrl = req.file.fileUrl; // comes directly from multer
        }

        const data = {
            projectName,
            description,
            projectImage: projectImageUrl
        };

        const result = await updateData(
            "builder_projects",
            data,
            `WHERE id = ${projectId}`
        );

        return handleSuccess(res, 200, Msg.projectUpdated, result);
    } catch (err) {
        console.error("Update failed:", err);
        return handleError(res, 500, Msg.internalServerError);
    }
};


export const addProjectTemplateImages = async (req, res) => {
    try {
        const { projectId } = req.body;

        if (!projectId) {
            return handleError(res, 400, "Project ID is required");
        }

        if (!req.files || req.files.length === 0) {
            return handleError(res, 400, "No images uploaded");
        }

        const uploadedImages = [];

        for (const file of req.files) {
            // file.fileUrl will come from createUploader()
            const imageData = {
                projectId,
                imageUrl: file.fileUrl,
            };

            await insertData("builder_project_templates_images", imageData);
            uploadedImages.push(file.fileUrl);
        }

        return handleSuccess(
            res,
            200,
            Msg.uploadSuccess || "Images uploaded successfully",
            uploadedImages
        );
    } catch (error) {
        console.error("Upload error:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};


export const deleteProjectTemplateImageById = async (req, res) => {
    try {
        const { id } = req.query;

        if (!id) {
            return handleError(res, 400, 'Image ID is required');
        }

        const [imageData] = await getData('builder_project_templates_images', `WHERE id = ${id}`);

        if (!imageData) {
            return handleError(res, 404, 'Image not found');
        }

        await deleteData('builder_project_templates_images', `WHERE id = ${id}`);

        return handleSuccess(res, 200, Msg.deletedSuccessfully || 'Image deleted successfully');
    } catch (err) {
        console.error('Error deleting image:', err);
        return handleError(res, 500, Msg.internalServerError);
    }
};


export const updateFeatures = async (req, res) => {
    try {
        const { id, featureName } = req.body;

        if (!id || !featureName) {
            return handleError(res, 400, 'Feature ID and feature name are required');
        }
        // Check if feature name already exists
        const existingFeature = await getData('builder_features', `WHERE featuresName = '${featureName}' AND id != ${id}`);

        if (existingFeature.length > 0) {
            return handleError(res, 400, "Feature name already exists");
        }

        const result = await updateData('builder_features', { featuresName: featureName }, `WHERE id = ${id}`);

        return handleSuccess(res, 200, Msg.projectUpdated, result);
    } catch (err) {
        console.error('Upload failed:', err);
        return handleError(res, 500, Msg.internalServerError);
    }
};
export const updateSubFeatures = async (req, res) => {
    try {
        const { id, subFeatureName, estimatedTime } = req.body;

        if (!id || !subFeatureName || !estimatedTime) {
            return handleError(res, 400, 'Sub feature ID and sub feature name and estimated time are required');
        }

        // Check if feature name already exists
        const existingFeature = await getFeatureNameBySubFeature(subFeatureName, id);

        if (existingFeature.length > 0) {
            return handleError(res, 400, `This Subfeature already exists in ${existingFeature[0].featuresName} feature`);
        }

        const result = await updateData('builder_subfeatures', { subFeaturesName: subFeatureName, estimated_time: estimatedTime }, `WHERE id = ${id}`);

        return handleSuccess(res, 200, 'Sub feature updated', result);
    } catch (err) {
        console.error('Upload failed:', err);
        return handleError(res, 500, Msg.internalServerError);
    }
};
export const getProjectTemplates = async (req, res) => {
    try {
        const { id } = req.query;
        if (!id) {
            return handleError(res, 400, 'Project ID is required');
        }

        const result = await getData('builder_project_templates_images', `WHERE projectId = ${id}`);
        return handleSuccess(res, 200, Msg.projectUpdated, result);
    } catch (err) {
        console.error('Upload failed:', err);
        return handleError(res, 500, Msg.internalServerError);
    }
};


export const deleteFeatures = async (req, res) => {
    try {
        const { id } = req.query;
        if (!id) {
            return handleError(res, 400, 'Feature ID is required');
        }

        const result = await deleteData('builder_features', `WHERE id = ${id}`);

        return handleSuccess(res, 200, Msg.projectUpdated, result);
    } catch (err) {
        console.error('Upload failed:', err);
        return handleError(res, 500, Msg.internalServerError);
    }
};


export const getAllBlogs = async (req, res) => {
    try {
       

        const getBlogs = await getData('blog_cms', '');

        if (getBlogs.length === 0) {
            return handleError(res, 404, "No Data found", []);
        }


        return handleSuccess(
            res,
            200,
            "Features with subfeatures fetched",
            getBlogs
        );

    } catch (err) {
        console.log(err);
        return handleError(res, 500, "Server error");
    }
};
export const getBlogById= async (req, res) => {
    try {
       const { id, slug } = req.query;
       let getBlogs = [];

        if (id) {
            getBlogs = await getData('blog_cms', `where id = ${id}`);
        } else if (slug) {
            getBlogs = await getSecureData('blog_cms', 'WHERE slug = ?', [slug.trim()]);
        } else {
            return handleError(res, 400, "Blog id or slug is required", []);
        }

        if (getBlogs.length === 0) {
            return handleError(res, 404, "No Data found", []);
        }


        return handleSuccess(
            res,
            200,
            "Features with subfeatures fetched",
            getBlogs
        );

    } catch (err) {
        console.log(err);
        return handleError(res, 500, "Server error");
    }
};

export const addBlogsCMS = async (req, res) => {
    try {
        const { title, slug, description, post_date, text_editor } = req.body;
        
        if (!req.file || req.file.length === 0) {
            return handleError(res, 400, "No images uploaded");
        }

        const normalizedSlug = slug?.trim();
        const existingSlug = await getSecureData("blog_cms", "WHERE slug = ?", [normalizedSlug]);

        if (existingSlug.length > 0) {
            return handleError(res, 400, "Slug already exists");
        }

        const paylaodData = {
            title,
            slug: normalizedSlug,
            description,
            post_date,
            text_editor,
            banner_image: req.file.fileUrl,
        };

        const uploadBlogs= await insertData("blog_cms", paylaodData);

        return handleSuccess(
            res,
            200,
            "Blog uploaded successfully",
            ''
        );
    } catch (error) {
        console.log("Upload error:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};
export const updateBlogsCMS = async (req, res) => {
    try {
        const { id, title, slug, description, post_date, text_editor } = req.body;
        
        if (!id) {
            return handleError(res, 400, "Blog ID is required");
        }

        const normalizedSlug = slug?.trim();
        const existingSlug = await getSecureData(
            "blog_cms",
            "WHERE slug = ? AND id != ?",
            [normalizedSlug, id]
        );

        if (existingSlug.length > 0) {
            return handleError(res, 400, "Slug already exists");
        }

        const existing = await getSecureData(
            "blog_cms",
            "WHERE id = ?",
            [id]
        );

        if (!existing || existing.length === 0) {
            return handleError(res, 404, "Blog not found");
        }

        let blogImageUrl = existing[0].banner_image;

        if (req.file) {
            blogImageUrl = req.file.fileUrl; // comes directly from multer
        }

        const paylaodData = {
            title,
            slug: normalizedSlug,
            description,
            post_date,
            text_editor,
            banner_image:blogImageUrl,
        };

        const updateBlogs= await updateData("blog_cms", paylaodData, `WHERE id = ${id}`);

        return handleSuccess(
            res,
            200,
            "Blog updated successfully",
            ''
        );
    } catch (error) {
        console.error("Upload error:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};
export const deleteBlog = async (req, res) => {
    try {
        const { id} = req.query;
        
        if (!id) {
            return handleError(res, 400, "Blog ID is required");
        }
   
        const updateBlogs= await deleteData("blog_cms", `WHERE id = ${id}`);

        return handleSuccess(
            res,
            200,
            "Blog deleted successfully",
            ''
        );
    } catch (error) {
        console.error("Upload error:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const getUserDashboardCounts= async (req, res) => {
    try {
       
        const getUserCount = await fetchCount('tbl_users', '');
        const getDraftProjects = await fetchCount('tbl_clientlnqueries', '');
        const userCount = getUserCount[0].total;
        const userProjectDrafts = getDraftProjects[0].total;
       
        const data = {
            userCount,
            userProjectDrafts
        };
       
        return handleSuccess(
            res,
            200,
            "Data fetched successfully",
            data
        );

    } catch (err) {
        console.log(err);
        return handleError(res, 500, "Server error");
    }
};
export const getRegistedUserGraph = async (req, res) => {
    try {
      const { month, year } = req.body;
  
      if (!month || !year) {
        return res
          .status(400)
          .json({ success: false, message: "Month and year are required." });
      }
  
      const monthInt = parseInt(month);
      const yearInt = parseInt(year);
  
      // Find number of days in the given month/year
      const daysInMonth = new Date(yearInt, monthInt, 0).getDate();
  
      // Create an array of all days
      const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  
      const userCount = await fetchUsersByDate(yearInt, monthInt);
    

      // Create a map for quick lookup
      const dayCountMap = new Map(userCount.map((r) => [r.day, r.count]));
  
      // Build final array of objects: [{ name: '1', value: 10 }, ...]
      const userGraphData = days.map((day) => ({
        name: day.toString(), // or use 'Day 1' if you want
        value: dayCountMap.get(day) || 0,
      }));
  
      return res.status(200).json({
        success: true,
        data: userGraphData,
      });
    } catch (error) {
      console.error("Error in getRegistedUserGraph:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
        error: error.message,
      });
    }
  };
  

  export const getDashboardData = async (req, res) => {
    try {

        const getUserCount = await fetchCount('tbl_users', '');
        const getDraftProjects = await fetchCount('tbl_clientlnqueries', `where projectStatus = 1`);
        const getTotalRevenue = await getRevenueStats();
        const userCount = getUserCount[0].total;
        const userProjectDrafts = getDraftProjects[0].total;
        const data = {
            userCount,
            userProjectDrafts,
            total_revenue: getTotalRevenue[0]?.total_revenue || 0,
            current_month_revenue: getTotalRevenue[0]?.current_month_revenue || 0,
            total_paying_subscriptions: getTotalRevenue[0]?.total_paying_subscriptions || 0
        };
        return res.status(200).json({
            success: true,
            data,
        });
 
    } catch (error) {
      console.error("Error in getRegistedUserGraph:", error);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
        error: error.message,
      });
    }
  };
  



  export const getAdminYearlyRevenue = async (req, res) => {
    try {
      const { year } = req.body;
  
      if (!year) {
        return res.status(400).json({
          success: false,
          message: "Year is required"
        });
      }
  
      const rows = await getYearlyMonthlyRevenue(year);
  
      // Create 12 month structure
      const months = [
        "Jan","Feb","Mar","Apr","May","Jun",
        "Jul","Aug","Sep","Oct","Nov","Dec"
      ];
  
      const formattedData = months.map((name, index) => {
        const found = rows.find(r => r.month === index + 1);
        return {
          month: name,
          revenue: found ? found.revenue : 0
        };
      });
  
      return res.json({
        success: true,
        year,
        data: formattedData
      });
  
    } catch (err) {
      console.error("Yearly Revenue API Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch yearly revenue"
      });
    }
  };

export const getDashboardOverview = async (req, res) => {
    try {
        const { range, from, to, userId, planKey, buildStatus } = req.query;
        const data = await getAdminDashboardOverview({
            range,
            from,
            to,
            userId,
            planKey,
            buildStatus,
        });

        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error) {
        console.error("Error in getDashboardOverview:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

export const getDashboardDeepDive = async (req, res) => {
    try {
        const { range, from, to, userId, planKey, buildStatus, limit } = req.query;
        const data = await getAdminDashboardDeepDive({
            range,
            from,
            to,
            userId,
            planKey,
            buildStatus,
            limit,
        });

        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error) {
        console.error("Error in getDashboardDeepDive:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: error.message,
        });
    }
};

export const fetchAIModels = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            status = "",
        } = req.query;

        const options = {
            page: Math.max(Number.parseInt(page, 10) || 1, 1),
            limit: Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100),
            searchKey: search,
            searchColumn: "name",
            orderBy: "id DESC"
        };

        let whereClause = "WHERE 1=1";
        const params = [];

        if (status !== "" && status !== "all") {
            whereClause += " AND status = ?";
            params.push(status);
        }

        const result = await getDataPagination("ai_models", whereClause, options);

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful || "Data retrieved successfully",
            result.data,
            result.pagination ? result.pagination.total : result.data.length
        );
    } catch (error) {
        console.error("Error in fetchAIModels:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const addAIModel = async (req, res) => {
    try {
        const {
            model_id,
            name,
            description = "",
            icon,
            tag = "",
            internal,
            is_default = 0,
            status = 1
        } = req.body;

        const normalizedModelId = model_id?.trim();
        const existingModel = await getSecureData("ai_models", "WHERE model_id = ?", [normalizedModelId]);

        if (existingModel.length > 0) {
            return handleError(res, 400, "Model ID already exists");
        }

        const isDefaultVal = is_default ? 1 : 0;

        if (isDefaultVal === 1) {
            await updateData("ai_models", { is_default: 0 }, "WHERE 1=1");
        }

        const payloadData = {
            model_id: normalizedModelId,
            name,
            description,
            icon,
            tag,
            internal,
            is_default: isDefaultVal,
            status: status ? 1 : 0
        };

        await insertData("ai_models", payloadData);

        return handleSuccess(
            res,
            200,
            "AI Model added successfully",
            ""
        );
    } catch (error) {
        console.error("Error in addAIModel:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const updateAIModel = async (req, res) => {
    try {
        const {
            id,
            model_id,
            name,
            description = "",
            icon,
            tag = "",
            internal,
            is_default = 0,
            status = 1
        } = req.body;

        if (!id) {
            return handleError(res, 400, "ID is required");
        }

        const normalizedModelId = model_id?.trim();
        const existingModel = await getSecureData("ai_models", "WHERE model_id = ? AND id != ?", [normalizedModelId, id]);

        if (existingModel.length > 0) {
            return handleError(res, 400, "Model ID already exists");
        }

        const existing = await getSecureData("ai_models", "WHERE id = ?", [id]);
        if (!existing || existing.length === 0) {
            return handleError(res, 404, "AI Model not found");
        }

        const isDefaultVal = is_default ? 1 : 0;

        if (isDefaultVal === 1) {
            await updateData("ai_models", { is_default: 0 }, "WHERE 1=1");
        }

        const payloadData = {
            model_id: normalizedModelId,
            name,
            description,
            icon,
            tag,
            internal,
            is_default: isDefaultVal,
            status: status ? 1 : 0
        };

        await updateData("ai_models", payloadData, `WHERE id = ${id}`);

        return handleSuccess(
            res,
            200,
            "AI Model updated successfully",
            ""
        );
    } catch (error) {
        console.error("Error in updateAIModel:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const deleteAIModel = async (req, res) => {
    try {
        const { id } = req.query;

        if (!id) {
            return handleError(res, 400, "ID is required");
        }

        const existing = await getSecureData("ai_models", "WHERE id = ?", [id]);
        if (!existing || existing.length === 0) {
            return handleError(res, 404, "AI Model not found");
        }

        await deleteData("ai_models", `WHERE id = ${id}`);

        return handleSuccess(
            res,
            200,
            "AI Model deleted successfully",
            ""
        );
    } catch (error) {
        console.error("Error in deleteAIModel:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const exportUsersProjects = async (req, res) => {
    try {
        const filters = {
            search: req.query.search || "",
            status: req.query.status || req.query.build_status || "",
            from: req.query.from || req.query.created_from || "",
            to: req.query.to || req.query.created_to || "",
            date_preset: req.query.date_preset || req.query.preset || ""
        };

        const rows = await exportUsersProjectsData(filters);

        const escapeCSV = (val) => {
            if (val === null || val === undefined) return '""';
            const str = String(val);
            return `"${str.replace(/"/g, '""')}"`;
        };

        const headers = [
            "User ID",
            "User Name",
            "Email",
            "Phone",
            "Country",
            "Project ID",
            "Project Name",
            "Prompt",
            "Live URL",
            "Build Status"
        ];

        let csvContent = headers.join(",") + "\n";

        rows.forEach(row => {
            const line = [
                escapeCSV(row.user_id),
                escapeCSV(row.user_name),
                escapeCSV(row.user_email),
                escapeCSV(row.user_phone),
                escapeCSV(row.user_country),
                escapeCSV(row.project_id),
                escapeCSV(row.project_name),
                escapeCSV(row.project_prompt),
                escapeCSV(row.live_url),
                escapeCSV(row.build_status)
            ];
            csvContent += line.join(",") + "\n";
        });

        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const dynamicFilename = `users_projects_report_${year}-${month}-${day}_${hours}-${minutes}-${seconds}.csv`;

        res.setHeader("Content-Type", "text/csv");
        res.setHeader("Content-Disposition", `attachment; filename=${dynamicFilename}`);
        return res.status(200).send(csvContent);
    } catch (error) {
        console.error("Export users projects error:", error);
        return handleError(res, 500, Msg.internalServerError);
    }
};

export const runDailyExportCron = async () => {
    try {
        console.log("[Daily CSV Cron] Querying active database records for yesterday...");
        
        // Calculate yesterday's date (local time) to fetch exactly yesterday's 24 hours of data
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const y_year = yesterday.getFullYear();
        const y_month = String(yesterday.getMonth() + 1).padStart(2, '0');
        const y_day = String(yesterday.getDate()).padStart(2, '0');
        const yesterdayStr = `${y_year}-${y_month}-${y_day}`;

        const rows = await exportUsersProjectsData({
            created_from: yesterdayStr,
            created_to: yesterdayStr
        });

        const escapeCSV = (val) => {
            if (val === null || val === undefined) return '""';
            const str = String(val);
            return `"${str.replace(/"/g, '""')}"`;
        };

        const headers = [
            "User ID",
            "User Name",
            "Email",
            "Phone",
            "Country",
            "Registered At",
            "Project ID",
            "Project Name",
            "Prompt",
            "Project Created At",
            "Live URL",
            "Build Status"
        ];

        let csvContent = headers.join(",") + "\n";

        rows.forEach(row => {
            const line = [
                escapeCSV(row.user_id),
                escapeCSV(row.user_name),
                escapeCSV(row.user_email),
                escapeCSV(row.user_phone),
                escapeCSV(row.user_country),
                escapeCSV(row.user_registered_at),
                escapeCSV(row.project_id),
                escapeCSV(row.project_name),
                escapeCSV(row.project_prompt),
                escapeCSV(row.project_created_at),
                escapeCSV(row.live_url),
                escapeCSV(row.build_status)
            ];
            csvContent += line.join(",") + "\n";
        });

        const filename = `users_projects_report_${yesterdayStr}.csv`;

        // Get recipients list from env
        const recipientEmails = process.env.EXPORT_REPORT_EMAILS || process.env.ADMIN_EMAIL;
        if (!recipientEmails) {
            console.warn("[Daily CSV Cron] No recipient email configured in EXPORT_REPORT_EMAILS or ADMIN_EMAIL.");
            return;
        }

        console.log(`[Daily CSV Cron] Sending report email to: ${recipientEmails}`);
        await sendDailyExportEmail(recipientEmails, csvContent, filename);
        console.log("[Daily CSV Cron] Daily report email successfully sent.");
    } catch (error) {
        console.error("[Daily CSV Cron] Failed to run daily report cron:", error.message || error);
    }
};

export const fetchUserFeedbacksForAdmin = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            feedback_type = "",
            from = "",
            to = "",
        } = req.query;

        const result = await fetchUserFeedbacksByAdmin({
            page,
            limit,
            search,
            feedback_type,
            from,
            to,
        });

        return handleSuccess(
            res,
            200,
            Msg.dataFoundSuccessful,
            result.rows,
            result.pagination.total,
        );
    } catch (err) {
        console.error(err);
        return handleError(res, 500, Msg.internalServerError);
    }
};







