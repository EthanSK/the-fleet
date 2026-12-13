#!/bin/bash
# Swift reports "All tests" once per test bundle on recent Xcode. The
# generic checker takes the largest total to avoid counting nested suites.
# Emit one count of unique passing XCTest cases across bundles. — GPT-6.3 Astra
set -euo pipefail
cd "$(dirname "$0")/.."
export FLEET_RENDER_DIR="$PWD/.build.noindex/review"
mkdir -p "$FLEET_RENDER_DIR"
swift test --disable-keychain --jobs 2 --scratch-path .build.noindex 2>&1 |
  awk '{
    print
    if (/^Test Case .* passed \(/) {
      sub(/ passed \(.*/, "")
      if (!seen[$0]++) passed++
    }
  }
  END { print "Desktop cases passed:", passed + 0 }'
