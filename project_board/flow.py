"""Ask Flow, Frappe's AI assistant, from the board: the Home box and the command palette.

The chat itself is Flow's: this module only checks that the user may use it and starts a
session, the way Frappe CRM's Home does. Everything after that (following the answer,
approvals, feedback, earlier chats) goes straight to `frappe.flow.api`.
"""

import frappe
from frappe import _

# Flow asks before it changes anything, so a question typed on Home never edits a task
# behind the user's back. Approvals are answered in the card or in Flow's panel.
APPROVAL_MODE = "Ask"


def flow_available() -> bool:
	"""Whether this user can chat with Flow here.

	Frappe versions before Flow have no `frappe.flow`. Flow must be set up (a model with a
	key), and the user needs to be allowed to start a Flow Session, which the Flow User
	role or System Manager gives.
	"""
	try:
		from frappe.flow import is_enabled
	except ImportError:
		return False
	return bool(is_enabled()) and frappe.has_permission("Flow Session", "create")


@frappe.whitelist(methods=["POST"])
def ask_flow(message: str) -> dict:
	"""Start a new Flow chat with `message` and return its session; the answer streams in."""
	if not flow_available():
		frappe.throw(_("Flow is not set up on this site"), frappe.PermissionError)
	if not (message or "").strip():
		frappe.throw(_("Tell Flow what you want to get done"))

	from frappe.flow.api import create_session, run

	session = create_session(approval_mode=APPROVAL_MODE)["name"]
	run(session, message)
	return {"session": session}
