// Escape user input before using it in a MongoDB $regex query so that
// characters like ( [ * + cannot produce an invalid-regex 500 error.
module.exports = function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};
