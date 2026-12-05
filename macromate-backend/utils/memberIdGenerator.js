// macromate-backend/utils/memberIdGenerator.js
const generateMemberId = async (connection, role = 'client') => {
  const currentYear = new Date().getFullYear();
  const isTrainer = (role || '').toLowerCase() === 'trainer';
  const prefix = isTrainer ? `VT-${currentYear}-` : `VM-${currentYear}-`;

  const [rows] = await connection.query(
    'SELECT member_id FROM users WHERE member_id LIKE ? ORDER BY member_id DESC LIMIT 20',
    [`${prefix}%`]
  );

  let maxSeq = 0;
  if (rows && rows.length > 0) {
    for (const row of rows) {
      if (row.member_id) {
        const match = row.member_id.match(/\d+$/);
        if (match) {
          const num = parseInt(match[0], 10);
          if (num > maxSeq) maxSeq = num;
        }
      }
    }
  }

  const nextNumber = maxSeq + 1;
  const paddedNumber = String(nextNumber).padStart(5, '0');
  return `${prefix}${paddedNumber}`;
};

module.exports = { generateMemberId };
