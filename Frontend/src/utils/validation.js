/**
 * Validates a node's configuration based on its type.
 *
 * @param {string} nodeType - The logical node type (e.g. 'KEYWORD_MATCH', 'SEND_TEXT_MESSAGE')
 * @param {object} config - The configuration object for the node
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateNodeConfig(nodeType, config = {}) {
  const errors = {}

  switch (nodeType) {
    case 'KEYWORD_MATCH':
      if (!config.keyword || config.keyword.trim() === '') {
        errors.keyword = 'Keyword is required'
      }
      break

    case 'SEND_TEXT_MESSAGE':
      if (!config.message || config.message.trim() === '') {
        errors.message = 'Message is required'
      }
      break

    case 'SEND_TEMPLATE_MESSAGE':
      if (!config.templateName || config.templateName.trim() === '') {
        errors.templateName = 'Template name is required'
      }
      if (!config.languageCode || config.languageCode.trim() === '') {
        errors.languageCode = 'Language code is required'
      }
      break

    case 'WEBHOOK_FORWARD':
      if (!config.url || config.url.trim() === '') {
        errors.url = 'URL is required'
      } else if (!/^https:\/\/[^\s]+/.test(config.url)) {
        errors.url = 'URL must be a valid HTTPS URL'
      }
      break

    // No required config for these types
    case 'MESSAGE_RECEIVED':
    case 'ACCOUNT_STATUS_CHANGE':
    case 'CONDITION':
    case 'START':
    default:
      break
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  }
}
