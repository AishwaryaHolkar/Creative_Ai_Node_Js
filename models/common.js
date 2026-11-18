import db from "../config/db.js";

export const insertData = async (table, data) => {
  return db.query(`INSERT INTO ${table} SET ?`, [data]);
};

export const updateData = async (table, data, where) => {
  return db.query(`update ${table} SET ? ${where}`, [data]);
};
export const updateSecureData = async (
  table,
  data,
  whereClause = "",
  params = []
) => {

  if (!table || !data || Object.keys(data).length === 0) {
    throw new Error("Table and data are required");
  }

  const query = `UPDATE ${table} SET ? ${whereClause}`;

  return db.query(query, [data, ...params]);
};

export const getDataPagination = async (table, where = '', options = {}) => {
  const { page, limit, searchKey, searchColumn = 'projectName', orderBy = '' } = options;

  let paginationClause = '';
  let searchClause = '';
  const params = [];

  if (searchKey) {
    searchClause = where ? ` AND ${searchColumn} LIKE ?` : `WHERE ${searchColumn} LIKE ?`;
    params.push(`%${searchKey}%`);
  }
  const countQuery = `SELECT COUNT(*) as total FROM ${table} ${where} ${searchClause}`;
  let dataQuery = `SELECT * FROM ${table} ${where} ${searchClause}`;

  if (orderBy) {
    dataQuery += ` ORDER BY ${orderBy}`;
  }

  if (page && limit) {
    const offset = (page - 1) * limit;
    paginationClause = ` LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    dataQuery += paginationClause;
  }


  const rows = await db.query(dataQuery, params);  // returns just rows
  const count = await db.query(countQuery,params.slice(0, params.length - 2)); // also just rows

  return {
    data: rows,
    pagination: page && limit ? { total: count[0]?.total || 0, page, limit } : null
  };
};

export const getData = async (table, where) => {
  return db.query(`select * from ${table} ${where}`);
};

export const getSecureData = async (
  table,
  whereClause = "",
  params = []
) => {

  if (!table) {
    throw new Error("Table name is required");
  }

  const query = `SELECT * FROM ${table} ${whereClause}`;

  return db.query(query, params);
};



export const getDataWithJoin = async ({
  baseTable,
  joinTable,
  baseAlias = 'a',
  joinAlias = 'b',
  baseFields = '*',
  joinFields = [],
  onCondition,
  where = '',
}) => {
  const joinFieldsStr = joinFields.map(field => `${joinAlias}.${field}`).join(', ');
  const query = `
    SELECT ${baseAlias}.*, ${joinFieldsStr}
    FROM ${baseTable} ${baseAlias}
    LEFT JOIN ${joinTable} ${joinAlias} ON ${onCondition}
    ${where}
  `;
  return db.query(query);
};

export const getDistinctData = async (table, where) => {
  return db.query(`select ${table} ${where}`);
};

export const deleteData = async (table, where) => {
  return db.query(`Delete from ${table} ${where}`);
};

export const deleteSecureData = async (
  table,
  whereClause = "",
  params = []
) => {

  if (!table) {
    throw new Error("Table name is required");
  }

  const query = `DELETE FROM ${table} ${whereClause}`;

  return db.query(query, params);
};

export const fetchCount = async (table, where) => {
  return db.query(`select count(*) as total from ${table} ${where}`);
};

export const getSelectedColumn = async (column, table, where) => {
  return db.query(`select ${column} from ${table} ${where}`);
};

export const getSecureSelectedColumn = async (
  column,
  table,
  whereClause = "",
  params = []
) => {

  if (!column || !table) {
    throw new Error("Column and table are required");
  }

  const query = `SELECT ${column} FROM ${table} ${whereClause}`;

  return db.query(query, params);
};

export const filtertags = async (search) => {
  let where = ` WHERE tag_name LIKE '%${search}%'`;
  const query = `SELECT * FROM tags ${where} ORDER BY id DESC`;
  return db.query(query);
};






