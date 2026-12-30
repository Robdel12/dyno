# Interactor.js

Source from [Interactor.js 3.6.2](https://github.com/wwilsman/interactor.js/tree/d22e523485359a924cedfbc32ee3912c80319dbb), commit `d22e523485359a924cedfbc32ee3912c80319dbb`. Its MIT license is in [LICENSE](LICENSE).

Dyno ships this snapshot so apps don't need Git subdependencies or an Interactor build step. The generator adds `.js` to two imports in `lib/actions/type.js` so Node can load the package as an ES module. It generates types from the upstream source with Dyno's pinned TypeScript version.

To update it, change the revision in `scripts/vendor-interactor.js` and run `npm run vendor:interactor`. Review the source and declaration diff, then run the package and browser tests. Don't edit the snapshot by hand.
