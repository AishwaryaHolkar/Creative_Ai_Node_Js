// cron/sendDraftReminder.js
import { getData, getDataPagination, getSelectedColumn, insertData, updateData, deleteData } from '../models/common.js';
import db from "../config/db.js";
import transporter from "../utils/transporter.js";
import { draftReminderEmail } from "../utils/emailTemplates.js";


