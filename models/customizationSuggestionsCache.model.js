import db from "../config/db.js";

/**
 * Fetch cached customization suggestions for a template.
 * @param {string} publicTemplateId 
 * @returns {Promise<object|null>}
 */
export const getSuggestionsFromCache = async (publicTemplateId) => {
  const rows = await db.query(
    "SELECT suggestions_json FROM customization_suggestions_cache WHERE public_template_id = ? LIMIT 1",
    [publicTemplateId]
  );
  return rows && rows.length > 0 ? rows[0] : null;
};

/**
 * Cache customization suggestions for a template.
 * @param {string} publicTemplateId 
 * @param {object} suggestions 
 * @returns {Promise<any>}
 */
export const saveSuggestionsToCache = async (publicTemplateId, suggestions) => {
  const query = `
    INSERT INTO customization_suggestions_cache (public_template_id, suggestions_json)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE suggestions_json = VALUES(suggestions_json)
  `;
  return db.query(query, [publicTemplateId, JSON.stringify(suggestions)]);
};

/**
 * Delete cached suggestions for a template (cache invalidation).
 * @param {string} publicTemplateId 
 * @returns {Promise<any>}
 */
export const deleteSuggestionsFromCache = async (publicTemplateId) => {
  return db.query(
    "DELETE FROM customization_suggestions_cache WHERE public_template_id = ?",
    [publicTemplateId]
  );
};
