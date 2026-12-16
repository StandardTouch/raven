import json

# Native tokens are minted by the app's Firebase project. Raven Cloud sends with its own.
NATIVE_KINDS = ("app", "mobile")
FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"


def account_from_json(raw):
	"""The Firebase key, or None when it is missing or not a service account."""
	if not raw:
		return None
	try:
		account = json.loads(raw)
	except json.JSONDecodeError:
		return None
	if not isinstance(account, dict):
		return None
	if not all(account.get(key) for key in ("project_id", "private_key", "client_email")):
		return None
	return account


def messages_for_relay(messages):
	"""What Raven Cloud still delivers: browsers, whose tokens are its own."""
	web = [message for message in messages if message.get("device_kind") == "web"]
	return [without_device_kind(message) for message in web]


def all_for_relay(messages):
	"""Every device, when this site has no Firebase key of its own."""
	return [without_device_kind(message) for message in messages]


def without_device_kind(message):
	return {key: value for key, value in message.items() if key != "device_kind"}


def fcm_body(token, message):
	"""One FCM HTTP v1 message. iOS shows the title; Android draws from the data."""
	body = {"message": {"token": token}}
	data = string_data(message)
	if data:
		body["message"]["data"] = data
	notification = message.get("notification")
	if notification:
		body["message"]["notification"] = visible_text(notification)
		body["message"]["apns"] = mutable_alert()
	else:
		body["message"]["android"] = {"priority": "HIGH"}
	return body


def visible_text(notification):
	return {"title": notification.get("title") or "", "body": notification.get("body") or ""}


def mutable_alert():
	"""Lets the iOS extension dress the banner before the phone shows it."""
	return {"payload": {"aps": {"sound": "default", "mutable-content": 1}}}


def string_data(message):
	"""FCM accepts only strings. The app reads tag and image from this map."""
	data = {}
	for key, value in (message.get("data") or {}).items():
		data[key] = "" if value is None else str(value)
	for key in ("tag", "click_action", "image"):
		if message.get(key) and key not in data:
			data[key] = str(message[key])
	return data


def send_native(settings, messages):
	"""Send the app's tokens with this site's Firebase key. False when none is saved."""
	account = saved_account(settings)
	if not account:
		return False
	try:
		deliver(account, messages)
	except Exception:
		import frappe

		frappe.log_error(title="Firebase push failed")
	return True


def saved_account(settings):
	try:
		raw = settings.get_password("fcm_service_account", raise_exception=False)
	except Exception:
		return None
	return account_from_json(raw)


def deliver(account, messages):
	access_token = fetch_access_token(account)
	for message in messages:
		if message.get("device_kind") not in NATIVE_KINDS:
			continue
		for device in message.get("tokens") or []:
			post_message(account["project_id"], access_token, fcm_body(device, message))


def fetch_access_token(account):
	import frappe
	from google.auth.transport.requests import Request
	from google.oauth2 import service_account

	cache_key = f"raven:fcm:{account.get('client_email')}"
	cached = frappe.cache.get_value(cache_key)
	if cached:
		return cached
	credentials = service_account.Credentials.from_service_account_info(account, scopes=[FCM_SCOPE])
	credentials.refresh(Request())
	frappe.cache.set_value(cache_key, credentials.token, expires_in_sec=50 * 60)
	return credentials.token


def post_message(project_id, access_token, body):
	import frappe
	import requests

	url = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"
	response = requests.post(
		url,
		headers={"Authorization": f"Bearer {access_token}"},
		json=body,
		timeout=15,
	)
	if response.ok:
		return
	frappe.log_error(
		title="Firebase push was refused",
		message=f"{response.status_code} {response.text}",
	)
