# Requirements Document

## Introduction

This document defines the requirements for the **Flow Builder Frontend** — a React-based single-page application (SPA) that provides SmartX Technologies' admin users with a visual, drag-and-drop workflow editor dashboard for the Meta WhatsApp Tech Provider platform.

The frontend connects to the existing Spring Boot backend API at `localhost:8081` (configurable via environment variable). It allows admin users to create, edit, activate/deactivate, and delete WhatsApp automation workflows composed of trigger conditions and ordered action sequences. The visual canvas is node-based, similar to the reference UI at whizup.smartxtech.co, with a left sidebar of node types, a central drag-and-drop canvas, and a top toolbar for flow metadata.

---

## Glossary

- **Flow_Builder**: The React SPA that provides the visual workflow editor dashboard.
- **Canvas**: The central drag-and-drop area where workflow nodes are placed and connected.
- **Node**: A visual element on the Canvas representing either a Trigger or an Action in a workflow.
- **Trigger_Node**: A Node that represents the event that starts a workflow (KEYWORD_MATCH, MESSAGE_RECEIVED, ACCOUNT_STATUS_CHANGE).
- **Action_Node**: A Node that represents an action to execute (SEND_TEXT_MESSAGE, SEND_TEMPLATE_MESSAGE, WEBHOOK_FORWARD).
- **Edge**: A directed connection between two Nodes on the Canvas representing execution order.
- **Sidebar**: The left panel listing available node types grouped into "Message Types" and "Actions".
- **Toolbar**: The top bar of the editor containing the flow name, active/inactive toggle, and save/delete controls.
- **Workflow_API**: The backend REST API at `POST/GET/PUT/PATCH/DELETE /api/v1/workflows`.
- **Admin_User**: An authenticated user with the ADMIN role who manages workflows.
- **WABA_ID**: The WhatsApp Business Account identifier scoped to the authenticated user's JWT.
- **Flow_List**: The dashboard page showing all workflows for the authenticated WABA_ID.
- **JWT**: The JSON Web Token used to authenticate requests to the Workflow_API.

---

## Requirements

### Requirement 1: Flow List Dashboard

**User Story:** As an Admin_User, I want to see all my workflows in a list dashboard, so that I can manage and navigate to individual flows.

#### Acceptance Criteria

1. WHEN the Admin_User navigates to the Flow_Builder root route, THE Flow_Builder SHALL fetch and display all workflows for the authenticated WABA_ID from the Workflow_API.
2. THE Flow_Builder SHALL display each workflow as a card showing the workflow name, trigger type, active/inactive status, and last updated timestamp.
3. WHEN the Workflow_API returns an empty list, THE Flow_Builder SHALL display an empty-state message with a prompt to create the first workflow.
4. IF the Workflow_API returns an error response, THEN THE Flow_Builder SHALL display an error notification with the HTTP status code and a retry button.
5. THE Flow_Builder SHALL provide a "New Flow" button that navigates the Admin_User to a blank canvas editor.
6. WHEN the Admin_User clicks a workflow card, THE Flow_Builder SHALL navigate to the canvas editor pre-loaded with that workflow's data.
7. THE Flow_Builder SHALL support pagination of the workflow list, displaying 10 workflows per page.

---

### Requirement 2: Canvas Editor — Node Placement

**User Story:** As an Admin_User, I want to drag nodes from the sidebar onto the canvas, so that I can visually compose a workflow.

#### Acceptance Criteria

1. THE Sidebar SHALL display node types grouped into two sections: "Message Types" (Text Buttons, Media Buttons, List, Catalogue Message, Single Product, Multi Product, Template) and "Actions" (Request Handover, Meta Conversations API, Condition, Connect Flow, Ask Address, Ask Location, Ask Question, Ask Media, Get Attribute, Add Tag, API Request 2.0).
2. WHEN the Admin_User drags a node type from the Sidebar and drops it onto the Canvas, THE Canvas SHALL create a new Node at the drop position.
3. THE Canvas SHALL enforce that exactly one Trigger_Node exists per workflow; if a Trigger_Node already exists and the Admin_User attempts to drop another, THE Canvas SHALL display an inline validation message and reject the drop.
4. WHEN a Node is placed on the Canvas, THE Canvas SHALL display the Node with its type label, a configuration icon, and connection handles.
5. THE Canvas SHALL allow the Admin_User to reposition any Node by dragging it to a new position.
6. WHEN the Admin_User double-clicks a Node, THE Canvas SHALL open a configuration panel for that Node.

---

### Requirement 3: Canvas Editor — Node Configuration

**User Story:** As an Admin_User, I want to configure each node's properties, so that the workflow performs the correct actions.

#### Acceptance Criteria

1. WHEN the Admin_User opens the configuration panel for a Trigger_Node of type KEYWORD_MATCH, THE Canvas SHALL display a text input field for the keyword value.
2. WHEN the Admin_User opens the configuration panel for a Trigger_Node of type MESSAGE_RECEIVED or ACCOUNT_STATUS_CHANGE, THE Canvas SHALL display a read-only confirmation that no additional configuration is required.
3. WHEN the Admin_User opens the configuration panel for an Action_Node of type SEND_TEXT_MESSAGE, THE Canvas SHALL display a multi-line text input for the message body.
4. WHEN the Admin_User opens the configuration panel for an Action_Node of type SEND_TEMPLATE_MESSAGE, THE Canvas SHALL display text inputs for `templateName` and `languageCode`.
5. WHEN the Admin_User opens the configuration panel for an Action_Node of type WEBHOOK_FORWARD, THE Canvas SHALL display a URL input field validated against the HTTPS URL format.
6. IF the Admin_User submits a configuration panel with a required field left empty, THEN THE Canvas SHALL display a field-level validation error and prevent the panel from closing.
7. WHEN the Admin_User saves a node configuration, THE Canvas SHALL update the Node's visual label to reflect the configured value.

---

### Requirement 4: Canvas Editor — Edge Connections

**User Story:** As an Admin_User, I want to connect nodes with edges to define execution order, so that the workflow runs actions in the correct sequence.

#### Acceptance Criteria

1. WHEN the Admin_User drags from a Node's output handle to another Node's input handle, THE Canvas SHALL create a directed Edge between the two Nodes.
2. THE Canvas SHALL prevent the Admin_User from creating a circular Edge (a connection that would form a cycle in the graph).
3. THE Canvas SHALL prevent the Admin_User from connecting two Action_Nodes of the same type in a way that would create duplicate consecutive actions.
4. WHEN the Admin_User clicks an Edge, THE Canvas SHALL highlight the Edge and display a delete button.
5. WHEN the Admin_User clicks the delete button on an Edge, THE Canvas SHALL remove the Edge from the Canvas.
6. THE Canvas SHALL visually distinguish the Edge direction with an arrowhead on the target end.

---

### Requirement 5: Toolbar — Flow Metadata

**User Story:** As an Admin_User, I want to set the flow name and active status from the toolbar, so that I can identify and control the workflow.

#### Acceptance Criteria

1. THE Toolbar SHALL display an editable text field pre-populated with the workflow name, defaulting to "Untitled Flow" for new workflows.
2. WHEN the Admin_User edits the flow name field and the field loses focus, THE Toolbar SHALL update the in-memory workflow name without saving to the Workflow_API.
3. IF the Admin_User clears the flow name field, THEN THE Toolbar SHALL display an inline validation error "Flow name is required" and restore the previous valid name on blur.
4. THE Toolbar SHALL display an Active/Inactive toggle switch reflecting the current `isActive` value of the workflow.
5. WHEN the Admin_User toggles the Active/Inactive switch on an existing saved workflow, THE Flow_Builder SHALL call `PATCH /api/v1/workflows/{id}/status` with the new boolean value and display a success toast notification.
6. IF the `PATCH /api/v1/workflows/{id}/status` call fails, THEN THE Flow_Builder SHALL revert the toggle to its previous state and display an error notification.

---

### Requirement 6: Save Workflow

**User Story:** As an Admin_User, I want to save the workflow I have built on the canvas, so that it is persisted and can be triggered by the flow engine.

#### Acceptance Criteria

1. THE Toolbar SHALL display a "Save" button that is enabled only when the canvas contains at least one Trigger_Node and one Action_Node connected by an Edge.
2. WHEN the Admin_User clicks "Save" for a new workflow, THE Flow_Builder SHALL serialize the canvas graph into the Workflow_API request format and call `POST /api/v1/workflows`.
3. WHEN the Admin_User clicks "Save" for an existing workflow, THE Flow_Builder SHALL call `PUT /api/v1/workflows/{id}` with the full updated workflow payload.
4. THE Flow_Builder SHALL serialize the canvas node order (depth-first traversal from the Trigger_Node) into the `actions` JSON array sent to the Workflow_API.
5. WHEN the Workflow_API returns a 201 or 200 response, THE Flow_Builder SHALL display a success toast notification and update the browser URL to include the workflow ID.
6. IF the Workflow_API returns a 400 response, THEN THE Flow_Builder SHALL display the validation error message from the response body.
7. IF the Workflow_API returns a 4xx or 5xx response other than 400, THEN THE Flow_Builder SHALL display a generic error notification with the HTTP status code.

---

### Requirement 7: Delete Workflow

**User Story:** As an Admin_User, I want to delete a workflow, so that I can remove flows that are no longer needed.

#### Acceptance Criteria

1. THE Toolbar SHALL display a "Delete" button that is enabled only when editing an existing saved workflow (one with a persisted ID).
2. WHEN the Admin_User clicks "Delete", THE Flow_Builder SHALL display a confirmation dialog with the workflow name and the text "This action cannot be undone."
3. WHEN the Admin_User confirms deletion, THE Flow_Builder SHALL call `DELETE /api/v1/workflows/{id}` and navigate back to the Flow_List on a 204 response.
4. IF the `DELETE /api/v1/workflows/{id}` call returns a 404, THEN THE Flow_Builder SHALL display an error notification "Workflow not found" and navigate back to the Flow_List.
5. WHEN the Admin_User cancels the confirmation dialog, THE Flow_Builder SHALL close the dialog and take no further action.

---

### Requirement 8: Authentication and API Integration

**User Story:** As an Admin_User, I want the frontend to authenticate with the backend API using my JWT, so that only authorized users can manage workflows.

#### Acceptance Criteria

1. THE Flow_Builder SHALL read the JWT from browser localStorage under the key `smartx_auth_token` and attach it as a `Bearer` token in the `Authorization` header of every Workflow_API request.
2. IF the JWT is absent from localStorage, THEN THE Flow_Builder SHALL redirect the Admin_User to the login page without making any Workflow_API calls.
3. IF the Workflow_API returns a 401 response, THEN THE Flow_Builder SHALL clear the JWT from localStorage and redirect the Admin_User to the login page.
4. IF the Workflow_API returns a 403 response, THEN THE Flow_Builder SHALL display an "Access Denied" error page without redirecting.
5. THE Flow_Builder SHALL read the backend API base URL from the environment variable `VITE_API_BASE_URL`, defaulting to `http://localhost:8081` if not set.

---

### Requirement 9: Canvas State Persistence (Local Draft)

**User Story:** As an Admin_User, I want unsaved canvas changes to be preserved if I accidentally navigate away, so that I do not lose work in progress.

#### Acceptance Criteria

1. WHILE the Admin_User has unsaved changes on the Canvas, THE Flow_Builder SHALL store the current canvas state (nodes, edges, flow name) in browser sessionStorage under the key `flow_draft_{workflowId}`.
2. WHEN the Admin_User navigates back to an editor with a matching `flow_draft_{workflowId}` key in sessionStorage, THE Flow_Builder SHALL offer a "Restore Draft" banner with "Restore" and "Discard" options.
3. WHEN the Admin_User clicks "Restore", THE Flow_Builder SHALL load the draft state onto the Canvas and remove the sessionStorage entry.
4. WHEN the Admin_User clicks "Discard", THE Flow_Builder SHALL remove the sessionStorage entry and load the last saved state from the Workflow_API.
5. WHEN the Admin_User successfully saves a workflow, THE Flow_Builder SHALL remove the corresponding `flow_draft_{workflowId}` entry from sessionStorage.

---

### Requirement 10: Responsive Layout and Accessibility

**User Story:** As an Admin_User, I want the Flow Builder to be usable on standard desktop screen sizes, so that I can work efficiently on my workstation.

#### Acceptance Criteria

1. THE Flow_Builder SHALL render correctly on viewport widths from 1280px to 2560px without horizontal scrolling of the main layout.
2. THE Sidebar SHALL be collapsible; WHEN the Admin_User clicks the collapse toggle, THE Sidebar SHALL animate to a 48px icon-only rail and the Canvas SHALL expand to fill the freed space.
3. THE Flow_Builder SHALL provide keyboard navigation: the Tab key SHALL move focus between interactive elements in the Toolbar and Sidebar; the Delete key SHALL remove a selected Node or Edge from the Canvas.
4. ALL interactive controls in the Flow_Builder SHALL have accessible labels readable by screen readers (aria-label or associated label elements).
5. THE Flow_Builder SHALL display a loading spinner while any Workflow_API request is in flight.
