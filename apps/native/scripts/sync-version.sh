#!/usr/bin/env bash
# Copies the app version from raven/__init__.py into the package.json files.
# The store versions stay in the native projects: iOS in the Xcode project,
# Android in android/app/build.gradle.
# `yarn native:version` from the repo root runs it on its own.
set -euo pipefail

cd "$(dirname "$0")/.."
version=$(grep -m1 -oE '__version__ = "[^"]+"' ../../raven/__init__.py | cut -d'"' -f2)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "No x.y.z version found in raven/__init__.py." >&2; exit 1; }

# macOS sed wants an empty backup suffix.
# Only the top-level "version" key: it is the one indented by two spaces.
for file in package.json ../../package.json; do
	sed -i '' -E "s/^  \"version\": \"[^\"]*\"/  \"version\": \"$version\"/" "$file"
done

echo "Version $version set for package.json"
