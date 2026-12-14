"""Existing sites listed the previous redirect. Add the stouch one the app now sends."""

from raven.patches.v3_0.add_native_oauth_redirect import execute as add_redirect


def execute():
	add_redirect()
