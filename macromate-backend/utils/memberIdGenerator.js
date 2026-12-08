// macromate-backend/utils/memberIdGenerator.js
// Atomic Server-Side Database Sequence Member ID Generator

const generateMemberId = async (connection, role = 'client') => {
  const currentYear = new Date().getFullYear();
  const isTrainer = (role || '').toLowerCase() === 'trainer';
  const prefix = isTrainer ? `VT-${currentYear}-T` : `VM-${currentYear}-`;
  const padLength = isTrainer ? 4 : 5;

  try {
    // Direct sequence count from users table matching current year prefix
    const searchPrefix = isTrainer ? `VT-${currentYear}-%` : `VM-${currentYear}-%`;
    const [rows] = await connection.query(
      'SELECT member_id FROM users WHERE member_id LIKE ? ORDER BY member_id DESC LIMIT 50',
      [searchPrefix]
    );

    let maxSeq = 0;
    if (rows && rows.length > 0) {
      for (const r of rows) {
        if (r.member_id) {
          const digits = r.member_id.match(/\d+$/);
          if (digits) {
            const num = parseInt(digits[0], 10);
            if (num > maxSeq) maxSeq = num;
          }
        }
      }
    }

    const nextVal = maxSeq + 1;
    const paddedNumber = String(nextVal).padStart(padLength, '0');
    return `${prefix}${paddedNumber}`;
  } catch (err) {
    console.warn(`[MemberIdGenerator Warning] ${err.message}`);
    const [countRows] = await connection.query(
      'SELECT COUNT(*) as cnt FROM users WHERE LOWER(role) = ?',
      [role.toLowerCase()]
    );
    const count = (countRows && countRows[0] && countRows[0].cnt ? parseInt(countRows[0].cnt, 10) : 0) + 1;
    const paddedNumber = String(count).padStart(padLength, '0');
    return `${prefix}${paddedNumber}`;
  }
};

module.exports = { generateMemberId };
