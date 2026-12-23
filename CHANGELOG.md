# Changelog

## [4.7.1](https://github.com/travish/git-flow/compare/4.7.0...4.7.1) (2026-12-23)


### Bug Fixes

* author the merge of a hotfix into preview as its owner ([e6f77bd](https://github.com/travish/git-flow/commit/e6f77bddfdb188335da8c15d95de3279b2e35237))
* start the checks of release PRs without approval ([a872a01](https://github.com/travish/git-flow/commit/a872a013f377f4b342129ca229d4520ef6659981))
* start the checks of release PRs without approval ([#187](https://github.com/travish/git-flow/issues/187)) ([611c42e](https://github.com/travish/git-flow/commit/611c42e1cd09592c02033308979c54216c3d2cd5))

## [4.7.0](https://github.com/travish/git-flow/compare/4.6.0...4.7.0) (2026-12-23)


### Features

* compare review models on pull requests with known bugs ([cff343b](https://github.com/travish/git-flow/commit/cff343b04423178cc31eadfd9056fa6ae41f26c0))


### Bug Fixes

* put the real line numbers in the diff that reviewers read ([3eae5fd](https://github.com/travish/git-flow/commit/3eae5fd7acde53e37237aeeb214a276aaecc9581))

## [4.6.0](https://github.com/travish/git-flow/compare/4.5.0...4.6.0) (2026-12-23)


### Features

* report project health and warn before the Claude token expires ([39bcb86](https://github.com/travish/git-flow/commit/39bcb863e0291e32f73f18858df81d76f6f670ad))

## [4.5.0](https://github.com/travish/git-flow/compare/4.4.0...4.5.0) (2026-12-23)


### Features

* draw a robot for each reviewer ([e098d34](https://github.com/travish/git-flow/commit/e098d3475189d941fa92d28f3f05b7bf9cce0ef7))
* give each reviewer its own name and avatar ([5799fcb](https://github.com/travish/git-flow/commit/5799fcb3c141f21482295708641b8e3b997f3250))
* keep auto-merge off and document approvals ([635830e](https://github.com/travish/git-flow/commit/635830eadf5eb5d5f2701b50f5ea08e4d9447eed))
* let reviewers approve pull requests ([71a8cc4](https://github.com/travish/git-flow/commit/71a8cc478637179453b7185b53c16975d447831e))


### Bug Fixes

* ignore line endings when comparing workflow files ([fddd70d](https://github.com/travish/git-flow/commit/fddd70db1d4c0cbd172e36468a193134e5ceb105))
* leave approvals of newer commits alone ([49172c7](https://github.com/travish/git-flow/commit/49172c7ac50ef54af3ca32cc5d0f2204602964a7))

## [4.4.0](https://github.com/travish/git-flow/compare/4.3.2...4.4.0) (2026-12-23)


### Features

* add a route for hotfixes ([991166d](https://github.com/travish/git-flow/commit/991166da81781048738f01931d99ff2380922773))


### Bug Fixes

* don't build twice after listing older changes again ([1064635](https://github.com/travish/git-flow/commit/1064635a370b18e3456e7bb45583f4691cb589da))
* refuse hotfixes that release more than a patch version ([908e58a](https://github.com/travish/git-flow/commit/908e58a028c865e1309768b6af4c8a98a72d1f7f))

## [4.3.2](https://github.com/travish/git-flow/compare/4.3.1...4.3.2) (2026-12-23)


### Bug Fixes

* list changes that are older than the last release ([d263196](https://github.com/travish/git-flow/commit/d263196bc6c378047b65c49229c8a1e7e128ebb3))

## [4.3.1](https://github.com/travish/git-flow/compare/4.3.0...4.3.1) (2026-12-23)


### Bug Fixes

* use Gemini 4 Hydrogen for Gemini reviews by default ([c6d0c2d](https://github.com/travish/git-flow/commit/c6d0c2db0e2d54c51eaa23508bd6d6688e878f3b))

## [4.3.0](https://github.com/travish/git-flow/compare/4.2.0...4.3.0) (2026-12-23)


### Features

* add Gemini reviews, started with a label ([2c65a8f](https://github.com/travish/git-flow/commit/2c65a8fa2b02e626f54a21b7d5b1c419b8cbdd38))
* tell reviewers not to report what is newer than their knowledge ([7beed23](https://github.com/travish/git-flow/commit/7beed23d3068ac5dcffed4d51a57c9387cdc5411))

## [4.2.0](https://github.com/travish/git-flow/compare/4.1.0...4.2.0) (2026-12-22)


### Features

* post review findings as threads that can be resolved ([7b34d93](https://github.com/travish/git-flow/commit/7b34d932e1d2f1fb263ab44d84b9580ea9973d64))

## [4.1.0](https://github.com/travish/git-flow/compare/4.0.1...4.1.0) (2026-12-22)


### Features

* delete branches after they are merged ([adf146c](https://github.com/travish/git-flow/commit/adf146cb2536675e71861577653a71b60a989665))

## [4.0.1](https://github.com/travish/git-flow/compare/4.0.0...4.0.1) (2026-12-22)


### Bug Fixes

* allow updating to a version again after a rollback ([78990c2](https://github.com/travish/git-flow/commit/78990c2df728760e535681a7b529046a22863ff7))

## [4.0.0](https://github.com/travish/git-flow/compare/3.3.0...4.0.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* Projects call the shared workflows instead of keeping copies, and the title check is now named "pr-title / pr-title".
* Projects call the shared workflows instead of keeping copies, and the title check is now named "pr-title / pr-title".

### Features

* share workflows with projects at a pinned release ([2177c5f](https://github.com/travish/git-flow/commit/2177c5f29a1b4e9c6e3f95c1b73defd5160cb3c1))


### Bug Fixes

* don't read git-flow with the project's release token ([8398522](https://github.com/travish/git-flow/commit/83985229aea02cc7ffffecbd49aeb1e6cfc6c5c5))
* keep dependabot from failing on the private template ([44900ce](https://github.com/travish/git-flow/commit/44900cea114127c1939948a1ecb00cf06e45a4fb))

## [3.3.0](https://github.com/travish/git-flow/compare/3.2.0...3.3.0) (2026-12-22)


### Features

* protect branches with shared rulesets ([68c3fcb](https://github.com/travish/git-flow/commit/68c3fcb3bd52fb4cab5d437386961d11569023e4))

## [3.2.0](https://github.com/travish/git-flow/compare/3.1.4...3.2.0) (2026-12-21)


### Features

* turn the repository into a project template ([0d9e335](https://github.com/travish/git-flow/commit/0d9e335414f526300af6dec37a5b58454f1c730e))


### Bug Fixes

* let chosen issue types override labels ([6aa6226](https://github.com/travish/git-flow/commit/6aa6226356ba6c3b5986604a7007eb7b728e92a9))

## [3.1.4](https://github.com/travish/git-flow/compare/3.1.3...3.1.4) (2026-12-21)


### Bug Fixes

* better releases ([999fa31](https://github.com/travish/git-flow/commit/999fa31c2e9e67a03deb938a0c17d15bf523905e))
* remove bump-patch-for-minor-pre-major ([8eb1b55](https://github.com/travish/git-flow/commit/8eb1b55c5ce147ba251ffcc07c43faa13df2c947))
* remove duplicate changelog entries ([5bb27be](https://github.com/travish/git-flow/commit/5bb27befb8e38572ffc1160800ac9f4d3f00c733))

## [3.1.3](https://github.com/travish/git-flow/compare/3.1.2...3.1.3) (2026-04-21)


### Bug Fixes

* reduce operational risk and configuration burden ([4db9fca](https://github.com/travish/git-flow/commit/4db9fca4761fdba650a1983e0de664dd5c14a9a8))
* true fast-forward ([ee370e0](https://github.com/travish/git-flow/commit/ee370e044ffe73c603a082aae97edc0fa66b1c9f))

## [3.1.2](https://github.com/travish/git-flow/compare/3.1.1...3.1.2) (2026-04-17)


### Reverts

* revert 296d9b3 ([3397f49](https://github.com/travish/git-flow/commit/3397f4970fd5c7223664dedf28000fca1d04b6bb))

## [3.1.1](https://github.com/travish/git-flow/compare/3.1.0...3.1.1) (2026-03-04)


### Bug Fixes

* bug_report.md, feature_request.md frontmatter fix ([588b486](https://github.com/travish/git-flow/commit/588b486feb48f01757c07654299d3c2e4d674cac))
* frontmatter validity ([c23d263](https://github.com/travish/git-flow/commit/c23d263c1c8be0127454a94016d3906681f761da))
* nextjs.instructions.md numbering ([aab0507](https://github.com/travish/git-flow/commit/aab0507ba1659285497514595981858422dd50c0))
* nextjs.instructions.md numbering ([a800064](https://github.com/travish/git-flow/commit/a800064f09ba9063aa7a704d0a7093892d9436ed))
* nextjs.instructions.md typos ([1c2ca87](https://github.com/travish/git-flow/commit/1c2ca871b9828b5c0203e696bcdbc8eb96ea57fc))

## [3.1.0](https://github.com/travish/git-flow/compare/3.0.0...3.1.0) (2026-02-04)


### Features

* finalize ([fe3c25d](https://github.com/travish/git-flow/commit/fe3c25d34feeb1a553241b1a7cab7501590c213f))

## [3.0.0](https://github.com/travish/git-flow/compare/2.2.0...3.0.0) (2026-02-04)


### Miscellaneous Chores

* release 3.0.0 ([0e0218e](https://github.com/travish/git-flow/commit/0e0218e069612cb749a674df276e6db6a6b7c920))

## [2.2.0](https://github.com/travish/git-flow/compare/2.2.0...2.2.0) (2026-02-04)


### Features

* 02, 03 workflow_dispatch: {} ([580d2c4](https://github.com/travish/git-flow/commit/580d2c497f4abf35e6331f23c5d39a3063eadcdd))
* detailed comments, README.md ([c13cf69](https://github.com/travish/git-flow/commit/c13cf69b2c792f99cd473932fa9c61183c794974))
* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
* get_version ([c4c00ef](https://github.com/travish/git-flow/commit/c4c00ef014c2e9042b321aaf6048de0e656ed422))
* include-component-in-tag: false ([6d9ef90](https://github.com/travish/git-flow/commit/6d9ef90ec0d35db3edd0dece43c003d91e5249c5))
* merge-release in 01-build-release.yml ([b40247b](https://github.com/travish/git-flow/commit/b40247b83bf2f9c252b677650419fc37c56c4fbc))
* modify if conditional to read source branch name ([51e1f66](https://github.com/travish/git-flow/commit/51e1f669e8b0c6987ed75f647fe91bfa601c382b))
* move release tag to 'main' ([84b21d5](https://github.com/travish/git-flow/commit/84b21d562a954772dc4b0512bf26ae937ef63856))
* reintroduce .github/workflows/02-tag-release.yml ([c5696c3](https://github.com/travish/git-flow/commit/c5696c35578141e965c593aad83950bed42e7a69))
* rename 02-tag-release.yml -&gt; 02-publish-release.yml ([262cbca](https://github.com/travish/git-flow/commit/262cbca9acf71f4d43dea87fa3d43db66a868c61))
* request-release in 01-build-release.yml ([47c3476](https://github.com/travish/git-flow/commit/47c3476a45433c76fd36857a938bac488b37e49c))
* retarget release pr to main ([7aedeb9](https://github.com/travish/git-flow/commit/7aedeb97aba0367b2623b74d2d09f82fa9d19e92))
* run 03-sync-release.yml on pull_request: closed ([299d0f4](https://github.com/travish/git-flow/commit/299d0f44ab14a87a0c7a41325d0997b0315e89b4))
* update pull-request-title-pattern ([45f2c1c](https://github.com/travish/git-flow/commit/45f2c1c884283e259f216ab25e7003267475046f))
* workflow_dispatch: {} ([f3b4498](https://github.com/travish/git-flow/commit/f3b44987121578d2d4b9e468cbe9967bfd5b7784))


### Bug Fixes

* dev -&gt; develop ([ce93fdc](https://github.com/travish/git-flow/commit/ce93fdc9a5473bb3745d18669d39250b34e59adb))
* if conditional in 01-build-release.yml ([b451352](https://github.com/travish/git-flow/commit/b451352dd59fbaa9ee8cf72bb088dfe1d9c792eb))
* target-branch: preview; skip-github-release: true ([f7f701c](https://github.com/travish/git-flow/commit/f7f701c7c8acb8188086eb3b0a8f9eac31af8ea1))


### Reverts

* "docs: attempting flavored git-flow 01-build-release.yml" ([8f4ed2a](https://github.com/travish/git-flow/commit/8f4ed2a333116ecc1c542747e8c521c442f8805b))
* "docs: attempting flavored git-flow 02-tag-release.yml" ([8671dcc](https://github.com/travish/git-flow/commit/8671dcc5b8d9ac884aeb1702e431c43de6f7cdfe))
* "docs: attempting flavored git-flow 03-sync-release.yml" ([fe16fcb](https://github.com/travish/git-flow/commit/fe16fcbefc7e069c995d0950cd9456bcd79f7371))
* "docs: comment target-branch" ([2c97738](https://github.com/travish/git-flow/commit/2c977384ea249e3e135d597a646e39878017a8b6))


### Miscellaneous Chores

* release 2.0.0 ([5061318](https://github.com/travish/git-flow/commit/506131825db5a345afc6fcbe988def73011c242c))
* release 2.2.0 ([bab47b1](https://github.com/travish/git-flow/commit/bab47b15394a34c6b74889886b260df335420e6f))

## [2.2.0](https://github.com/travish/git-flow/compare/2.1.0...2.2.0) (2026-02-04)


### Features

* 02, 03 workflow_dispatch: {} ([580d2c4](https://github.com/travish/git-flow/commit/580d2c497f4abf35e6331f23c5d39a3063eadcdd))
* detailed comments, README.md ([c13cf69](https://github.com/travish/git-flow/commit/c13cf69b2c792f99cd473932fa9c61183c794974))
* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
* get_version ([c4c00ef](https://github.com/travish/git-flow/commit/c4c00ef014c2e9042b321aaf6048de0e656ed422))
* include-component-in-tag: false ([6d9ef90](https://github.com/travish/git-flow/commit/6d9ef90ec0d35db3edd0dece43c003d91e5249c5))
* merge-release in 01-build-release.yml ([b40247b](https://github.com/travish/git-flow/commit/b40247b83bf2f9c252b677650419fc37c56c4fbc))
* move release tag to 'main' ([84b21d5](https://github.com/travish/git-flow/commit/84b21d562a954772dc4b0512bf26ae937ef63856))
* reintroduce .github/workflows/02-tag-release.yml ([c5696c3](https://github.com/travish/git-flow/commit/c5696c35578141e965c593aad83950bed42e7a69))
* rename 02-tag-release.yml -&gt; 02-publish-release.yml ([262cbca](https://github.com/travish/git-flow/commit/262cbca9acf71f4d43dea87fa3d43db66a868c61))
* request-release in 01-build-release.yml ([47c3476](https://github.com/travish/git-flow/commit/47c3476a45433c76fd36857a938bac488b37e49c))
* retarget release pr to main ([7aedeb9](https://github.com/travish/git-flow/commit/7aedeb97aba0367b2623b74d2d09f82fa9d19e92))
* update pull-request-title-pattern ([45f2c1c](https://github.com/travish/git-flow/commit/45f2c1c884283e259f216ab25e7003267475046f))
* workflow_dispatch: {} ([f3b4498](https://github.com/travish/git-flow/commit/f3b44987121578d2d4b9e468cbe9967bfd5b7784))


### Bug Fixes

* dev -&gt; develop ([ce93fdc](https://github.com/travish/git-flow/commit/ce93fdc9a5473bb3745d18669d39250b34e59adb))
* if conditional in 01-build-release.yml ([b451352](https://github.com/travish/git-flow/commit/b451352dd59fbaa9ee8cf72bb088dfe1d9c792eb))
* target-branch: preview; skip-github-release: true ([f7f701c](https://github.com/travish/git-flow/commit/f7f701c7c8acb8188086eb3b0a8f9eac31af8ea1))


### Reverts

* "docs: attempting flavored git-flow 01-build-release.yml" ([8f4ed2a](https://github.com/travish/git-flow/commit/8f4ed2a333116ecc1c542747e8c521c442f8805b))
* "docs: attempting flavored git-flow 02-tag-release.yml" ([8671dcc](https://github.com/travish/git-flow/commit/8671dcc5b8d9ac884aeb1702e431c43de6f7cdfe))
* "docs: attempting flavored git-flow 03-sync-release.yml" ([fe16fcb](https://github.com/travish/git-flow/commit/fe16fcbefc7e069c995d0950cd9456bcd79f7371))
* "docs: comment target-branch" ([2c97738](https://github.com/travish/git-flow/commit/2c977384ea249e3e135d597a646e39878017a8b6))


### Miscellaneous Chores

* release 2.0.0 ([5061318](https://github.com/travish/git-flow/commit/506131825db5a345afc6fcbe988def73011c242c))
* release 2.2.0 ([bab47b1](https://github.com/travish/git-flow/commit/bab47b15394a34c6b74889886b260df335420e6f))

## [2.1.0](https://github.com/travish/git-flow/compare/2.0.0...2.1.0) (2026-02-04)


### Features

* rename 02-tag-release.yml -&gt; 02-publish-release.yml ([262cbca](https://github.com/travish/git-flow/commit/262cbca9acf71f4d43dea87fa3d43db66a868c61))
* retarget release pr to main ([7aedeb9](https://github.com/travish/git-flow/commit/7aedeb97aba0367b2623b74d2d09f82fa9d19e92))
* update pull-request-title-pattern ([45f2c1c](https://github.com/travish/git-flow/commit/45f2c1c884283e259f216ab25e7003267475046f))

## [2.0.0](https://github.com/travish/git-flow/compare/1.9.0...2.0.0) (2026-02-04)


### Reverts

* "docs: attempting flavored git-flow 01-build-release.yml" ([8f4ed2a](https://github.com/travish/git-flow/commit/8f4ed2a333116ecc1c542747e8c521c442f8805b))
* "docs: attempting flavored git-flow 02-tag-release.yml" ([8671dcc](https://github.com/travish/git-flow/commit/8671dcc5b8d9ac884aeb1702e431c43de6f7cdfe))
* "docs: attempting flavored git-flow 03-sync-release.yml" ([fe16fcb](https://github.com/travish/git-flow/commit/fe16fcbefc7e069c995d0950cd9456bcd79f7371))
* "docs: comment target-branch" ([2c97738](https://github.com/travish/git-flow/commit/2c977384ea249e3e135d597a646e39878017a8b6))


### Miscellaneous Chores

* release 2.0.0 ([5061318](https://github.com/travish/git-flow/commit/506131825db5a345afc6fcbe988def73011c242c))

## [1.9.0](https://github.com/travish/git-flow/compare/1.8.0...1.9.0) (2026-02-03)


### Features

* detailed comments, README.md ([c13cf69](https://github.com/travish/git-flow/commit/c13cf69b2c792f99cd473932fa9c61183c794974))

## [1.8.0](https://github.com/travish/git-flow/compare/1.7.0...1.8.0) (2026-02-03)


### Features

* 02, 03 workflow_dispatch: {} ([580d2c4](https://github.com/travish/git-flow/commit/580d2c497f4abf35e6331f23c5d39a3063eadcdd))
* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
* get_version ([c4c00ef](https://github.com/travish/git-flow/commit/c4c00ef014c2e9042b321aaf6048de0e656ed422))
* include-component-in-tag: false ([6d9ef90](https://github.com/travish/git-flow/commit/6d9ef90ec0d35db3edd0dece43c003d91e5249c5))
* merge-release in 01-build-release.yml ([b40247b](https://github.com/travish/git-flow/commit/b40247b83bf2f9c252b677650419fc37c56c4fbc))
* move release tag to 'main' ([84b21d5](https://github.com/travish/git-flow/commit/84b21d562a954772dc4b0512bf26ae937ef63856))
* reintroduce .github/workflows/02-tag-release.yml ([c5696c3](https://github.com/travish/git-flow/commit/c5696c35578141e965c593aad83950bed42e7a69))
* request-release in 01-build-release.yml ([47c3476](https://github.com/travish/git-flow/commit/47c3476a45433c76fd36857a938bac488b37e49c))
* workflow_dispatch: {} ([f3b4498](https://github.com/travish/git-flow/commit/f3b44987121578d2d4b9e468cbe9967bfd5b7784))


### Bug Fixes

* dev -&gt; develop ([ce93fdc](https://github.com/travish/git-flow/commit/ce93fdc9a5473bb3745d18669d39250b34e59adb))
* if conditional in 01-build-release.yml ([b451352](https://github.com/travish/git-flow/commit/b451352dd59fbaa9ee8cf72bb088dfe1d9c792eb))
* target-branch: preview; skip-github-release: true ([f7f701c](https://github.com/travish/git-flow/commit/f7f701c7c8acb8188086eb3b0a8f9eac31af8ea1))

## [1.7.0](https://github.com/travish/git-flow/compare/1.6.0...1.7.0) (2026-02-03)


### Features

* move release tag to 'main' ([84b21d5](https://github.com/travish/git-flow/commit/84b21d562a954772dc4b0512bf26ae937ef63856))

## [1.6.0](https://github.com/travish/git-flow/compare/1.5.0...1.6.0) (2026-02-03)


### Features

* get_version ([c4c00ef](https://github.com/travish/git-flow/commit/c4c00ef014c2e9042b321aaf6048de0e656ed422))

## [1.5.0](https://github.com/travish/git-flow/compare/1.4.0...1.5.0) (2026-02-03)


### Features

* request-release in 01-build-release.yml ([47c3476](https://github.com/travish/git-flow/commit/47c3476a45433c76fd36857a938bac488b37e49c))

## [1.4.0](https://github.com/travish/git-flow/compare/1.3.0...1.4.0) (2026-02-03)


### Features

* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
* include-component-in-tag: false ([6d9ef90](https://github.com/travish/git-flow/commit/6d9ef90ec0d35db3edd0dece43c003d91e5249c5))
* merge-release in 01-build-release.yml ([b40247b](https://github.com/travish/git-flow/commit/b40247b83bf2f9c252b677650419fc37c56c4fbc))
* reintroduce .github/workflows/02-tag-release.yml ([c5696c3](https://github.com/travish/git-flow/commit/c5696c35578141e965c593aad83950bed42e7a69))


### Bug Fixes

* dev -&gt; develop ([ce93fdc](https://github.com/travish/git-flow/commit/ce93fdc9a5473bb3745d18669d39250b34e59adb))
* if conditional in 01-build-release.yml ([b451352](https://github.com/travish/git-flow/commit/b451352dd59fbaa9ee8cf72bb088dfe1d9c792eb))
* target-branch: preview; skip-github-release: true ([f7f701c](https://github.com/travish/git-flow/commit/f7f701c7c8acb8188086eb3b0a8f9eac31af8ea1))

## [1.3.0](https://github.com/travish/git-flow/compare/git-flow-1.2.0...git-flow-1.3.0) (2026-02-03)


### Features

* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
* merge-release in 01-build-release.yml ([b40247b](https://github.com/travish/git-flow/commit/b40247b83bf2f9c252b677650419fc37c56c4fbc))
* reintroduce .github/workflows/02-tag-release.yml ([c5696c3](https://github.com/travish/git-flow/commit/c5696c35578141e965c593aad83950bed42e7a69))


### Bug Fixes

* dev -&gt; develop ([ce93fdc](https://github.com/travish/git-flow/commit/ce93fdc9a5473bb3745d18669d39250b34e59adb))
* if conditional in 01-build-release.yml ([b451352](https://github.com/travish/git-flow/commit/b451352dd59fbaa9ee8cf72bb088dfe1d9c792eb))
* target-branch: preview; skip-github-release: true ([f7f701c](https://github.com/travish/git-flow/commit/f7f701c7c8acb8188086eb3b0a8f9eac31af8ea1))

## [1.2.0](https://github.com/travish/git-flow/compare/git-flow-1.1.0...git-flow-1.2.0) (2026-02-03)


### Features

* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
* reintroduce .github/workflows/02-tag-release.yml ([c5696c3](https://github.com/travish/git-flow/commit/c5696c35578141e965c593aad83950bed42e7a69))


### Bug Fixes

* target-branch: preview; skip-github-release: true ([f7f701c](https://github.com/travish/git-flow/commit/f7f701c7c8acb8188086eb3b0a8f9eac31af8ea1))

## [1.1.0](https://github.com/travish/git-flow/compare/git-flow-1.0.0...git-flow-1.1.0) (2026-02-02)


### Features

* generate RELEASE_PLEASE_TOKEN ([ff27d60](https://github.com/travish/git-flow/commit/ff27d606dc38941e676628b7a9057e695d829542))
