# DynamicHistory — Firefox maintenance build

An updated MIT-licensed version of [null-dev/DynamicHistory](https://github.com/null-dev/DynamicHistory).
Configure rules, test them safely in preview mode, and view accurate status indicators.

See [CHANGELOG.md](CHANGELOG.md) for changes and [INSTALL.md](INSTALL.md) for installation and verification.

The original Firefox extension ID is retained to preserve settings in the same Firefox profile across signed updates. Preview mode is the default for newly migrated rules. Back up settings before removing any distribution of the extension.

Run the dependency-free regression suite: `node --test tests/regression.test.cjs`.

Original copyright (c) 2017 Andy Bao. See LICENSE.
