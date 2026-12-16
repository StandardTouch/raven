import importlib.util
import json
import unittest
from pathlib import Path


def load_fcm_push():
	"""Load the module without importing the raven package, which needs Frappe."""
	path = Path(__file__).resolve().parents[1] / "fcm_push.py"
	spec = importlib.util.spec_from_file_location("fcm_push_under_test", path)
	module = importlib.util.module_from_spec(spec)
	spec.loader.exec_module(module)
	return module


fcm = load_fcm_push()


def account():
	return json.dumps(
		{
			"type": "service_account",
			"project_id": "raven-e51c9",
			"private_key": "key",
			"client_email": "a@b.c",
		}
	)


class TestFirebaseAccount(unittest.TestCase):
	def test_reads_a_service_account(self):
		parsed = fcm.account_from_json(account())
		self.assertEqual(parsed["project_id"], "raven-e51c9")

	def test_reads_a_pretty_printed_key(self):
		pretty = json.dumps(json.loads(account()), indent=2)
		self.assertEqual(fcm.account_from_json(pretty)["client_email"], "a@b.c")

	def test_rejects_anything_else(self):
		self.assertIsNone(fcm.account_from_json(""))
		self.assertIsNone(fcm.account_from_json("not json"))
		self.assertIsNone(fcm.account_from_json('{"project_id": "raven-e51c9"}'))


class TestFirebaseMessage(unittest.TestCase):
	def test_ios_shows_a_title_the_extension_can_dress(self):
		body = fcm.fcm_body(
			"TOKEN-IOS",
			{
				"notification": {"title": "Arya · erp.standardtouch.com", "body": "Hello"},
				"data": {"base_url": "https://erp.standardtouch.com", "from_user": "arya@example.com"},
				"tag": "erp.standardtouch.com:north",
				"image": "https://erp.standardtouch.com/face.png",
			},
		)
		message = body["message"]
		self.assertEqual(message["token"], "TOKEN-IOS")
		self.assertEqual(message["notification"]["title"], "Arya · erp.standardtouch.com")
		self.assertEqual(message["apns"]["payload"]["aps"]["mutable-content"], 1)
		self.assertEqual(message["data"]["tag"], "erp.standardtouch.com:north")
		self.assertEqual(message["data"]["image"], "https://erp.standardtouch.com/face.png")
		self.assertNotIn("android", message)

	def test_android_draws_from_the_data(self):
		body = fcm.fcm_body(
			"TOKEN-APP",
			{"data": {"push_title": "Arya", "push_body": "Hello", "channel_id": 12}, "tag": "north"},
		)
		message = body["message"]
		self.assertNotIn("notification", message)
		self.assertEqual(message["android"]["priority"], "HIGH")
		self.assertEqual(message["data"]["push_title"], "Arya")
		self.assertEqual(message["data"]["channel_id"], "12")
		self.assertEqual(message["data"]["tag"], "north")


class TestRelaySplit(unittest.TestCase):
	def messages(self):
		return [
			{"tokens": ["ios"], "device_kind": "mobile"},
			{"tokens": ["android"], "device_kind": "app"},
			{"tokens": ["web"], "device_kind": "web", "notification": {"title": "Arya"}},
		]

	def test_browsers_stay_with_raven_cloud(self):
		relay = fcm.messages_for_relay(self.messages())
		self.assertEqual(relay, [{"tokens": ["web"], "notification": {"title": "Arya"}}])

	def test_without_a_key_every_device_goes_to_raven_cloud(self):
		relay = fcm.all_for_relay(self.messages())
		self.assertEqual([message["tokens"][0] for message in relay], ["ios", "android", "web"])
		self.assertNotIn("device_kind", relay[0])


if __name__ == "__main__":
	unittest.main()
