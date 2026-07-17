/**
 * Format message by replacing placeholders and resolving spintax
 * @param {string} text - Message template
 * @param {object} client - Client object containing name, leadBy, etc.
 * @returns {string} Formatted text
 */
const formatMessage = (text, client) => {
  if (!text) return '';

  // 1. Replace placeholders (case-insensitive)
  let formatted = text
    .replace(/\{\{name\}\}/gi, client.name || '')
    .replace(/\{\{leadBy\}\}/gi, client.leadBy || '')
    .replace(/\{\{whatsappNumber\}\}/gi, client.whatsappNumber || '');

  // 2. Resolve Spintax: e.g. {Hi|Hello|Hey}
  const spintaxRegex = /\{([^{}]+)\}/g;
  let match;
  while ((match = spintaxRegex.exec(formatted)) !== null) {
    const options = match[1].split('|');
    const randomOption = options[Math.floor(Math.random() * options.length)].trim();
    formatted = formatted.replace(match[0], randomOption);
    // Reset regex index to scan from the beginning since the string length changed
    spintaxRegex.lastIndex = 0;
  }

  return formatted;
};

module.exports = { formatMessage };
