import TextMessageNode from './NodeTypes/TextMessageNode'
import ButtonMessageNode from './NodeTypes/ButtonMessageNode'
import MediaMessageNode from './NodeTypes/MediaMessageNode'
import ListMessageNode from './NodeTypes/ListMessageNode'
import TemplateMessageNode from './NodeTypes/TemplateMessageNode'
import ProductMessageNode from './NodeTypes/ProductMessageNode'
import WebhookTriggerNode from './NodeTypes/WebhookTriggerNode'
import APIRequestNode from './NodeTypes/APIRequestNode'
import ConditionNode from './NodeTypes/ConditionNode'
import DelayWaitNode from './NodeTypes/DelayWaitNode'
import TagUserNode from './NodeTypes/TagUserNode'
import AssignAgentNode from './NodeTypes/AssignAgentNode'
import AskQuestionNode from './NodeTypes/AskQuestionNode'
import CaptureEmailPhoneNode from './NodeTypes/CaptureEmailPhoneNode'
import LocationPickerNode from './NodeTypes/LocationPickerNode'
import SetAttributeNode from './NodeTypes/SetAttributeNode'

export const NODE_TYPE_REGISTRY = {
  // Message Components
  textMessage:        { component: 'textMessageNode',        label: 'Text Message',        isTrigger: false },
  buttonMessage:      { component: 'buttonMessageNode',      label: 'Button Message',      isTrigger: false },
  mediaMessage:       { component: 'mediaMessageNode',       label: 'Media Message',       isTrigger: false },
  listMessage:        { component: 'listMessageNode',        label: 'List Message',        isTrigger: false },
  templateMessage:    { component: 'templateMessageNode',    label: 'Template Message',    isTrigger: false },
  productMessage:     { component: 'productMessageNode',     label: 'Product Message',     isTrigger: false },

  // Action Components
  webhookTrigger:     { component: 'webhookTriggerNode',     label: 'Webhook Trigger',     isTrigger: true  },
  apiRequest:         { component: 'apiRequestNode',         label: 'API Request',         isTrigger: false },
  condition:          { component: 'conditionNode',          label: 'Condition',           isTrigger: false },
  delayWait:          { component: 'delayWaitNode',          label: 'Delay / Wait',        isTrigger: false },
  tagUser:            { component: 'tagUserNode',            label: 'Tag User',            isTrigger: false },
  assignAgent:        { component: 'assignAgentNode',        label: 'Assign Agent',        isTrigger: false },

  // Input Components
  askQuestion:        { component: 'askQuestionNode',        label: 'Ask Question',        isTrigger: false },
  captureEmailPhone:  { component: 'captureEmailPhoneNode',  label: 'Capture Email/Phone', isTrigger: false },
  locationPicker:     { component: 'locationPickerNode',     label: 'Location Picker',     isTrigger: false },

  // Attribute Components
  setAttribute:       { component: 'setAttributeNode',       label: 'Set Attribute',       isTrigger: false },
}

export const REACT_FLOW_NODE_TYPES = {
  textMessageNode:        TextMessageNode,
  buttonMessageNode:      ButtonMessageNode,
  mediaMessageNode:       MediaMessageNode,
  listMessageNode:        ListMessageNode,
  templateMessageNode:    TemplateMessageNode,
  productMessageNode:     ProductMessageNode,
  webhookTriggerNode:     WebhookTriggerNode,
  apiRequestNode:         APIRequestNode,
  conditionNode:          ConditionNode,
  delayWaitNode:          DelayWaitNode,
  tagUserNode:            TagUserNode,
  assignAgentNode:        AssignAgentNode,
  askQuestionNode:        AskQuestionNode,
  captureEmailPhoneNode:  CaptureEmailPhoneNode,
  locationPickerNode:     LocationPickerNode,
  setAttributeNode:       SetAttributeNode,
  // Legacy aliases kept for backward compatibility
  messageNode:            TextMessageNode,
  apiNode:                APIRequestNode,
  startNode:              WebhookTriggerNode,
}
