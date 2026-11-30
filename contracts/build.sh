#!/bin/bash

# CommodiChain Soroban Contracts Build Script
# This script builds all Soroban smart contracts for deployment

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "🔨 Building Soroban Smart Contracts for CommodiChain"
echo "=================================================="

# Check if Rust is installed
if ! command -v rustc &> /dev/null; then
    echo "❌ Rust is not installed"
    echo "Please install Rust from: https://rustup.rs/"
    exit 1
fi

echo "✅ Rust version: $(rustc --version)"

# Prefer Stellar CLI, fall back to Soroban CLI if present
CLI_VERSION="not-installed"
if command -v stellar &> /dev/null; then
    CLI_VERSION="$(stellar --version | head -n 1)"
    echo "✅ Stellar CLI version: $CLI_VERSION"
elif command -v soroban &> /dev/null; then
    CLI_VERSION="$(soroban --version | head -n 1)"
    echo "✅ Soroban CLI version: $CLI_VERSION"
else
    echo "ℹ️  Stellar/Soroban CLI not found; building WASM artifacts via cargo"
fi

# Check if WASM target is installed
if command -v rustup &> /dev/null; then
    if ! rustup target list --installed | grep -q "wasm32v1-none"; then
        echo "📦 Installing WASM target..."
        rustup target add wasm32v1-none
    fi
fi

echo "✅ WASM target is available"

# Build workspace contracts
echo ""
echo "🏗️  Building all workspace contracts..."
echo ""

cd "$SCRIPT_DIR"
cargo build --target wasm32v1-none --release

WASM_DIR="$SCRIPT_DIR/target/wasm32v1-none/release"
for contract_name in commodity_nft custodian_registry compliance_engine; do
    if [ -f "$WASM_DIR/$contract_name.wasm" ]; then
        echo "✅ $contract_name built successfully ($(du -h "$WASM_DIR/$contract_name.wasm" | cut -f1))"
    else
        echo "❌ $contract_name.wasm not found in $WASM_DIR"
        exit 1
    fi
done

# Create deployment directory at repo root
mkdir -p "$REPO_ROOT/deployment"
cp "$WASM_DIR/commodity_nft.wasm" "$REPO_ROOT/deployment/"
cp "$WASM_DIR/custodian_registry.wasm" "$REPO_ROOT/deployment/"
cp "$WASM_DIR/compliance_engine.wasm" "$REPO_ROOT/deployment/"
echo "✅ WASM files copied to deployment/ directory"

# Generate deployment info
cat > "$REPO_ROOT/deployment/contracts.json" << EOF
{
  "commodity_nft": {
    "wasm_file": "commodity_nft.wasm",
    "built_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "size_bytes": $(wc -c < "$REPO_ROOT/deployment/commodity_nft.wasm")
  },
  "custodian_registry": {
    "wasm_file": "custodian_registry.wasm",
    "built_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "size_bytes": $(wc -c < "$REPO_ROOT/deployment/custodian_registry.wasm")
  },
  "compliance_engine": {
    "wasm_file": "compliance_engine.wasm",
    "built_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "size_bytes": $(wc -c < "$REPO_ROOT/deployment/compliance_engine.wasm")
  },
  "build_info": {
    "rust_version": "$(rustc --version)",
    "cli_version": "$CLI_VERSION",
    "target": "wasm32v1-none",
    "optimization": "release"
  }
}
EOF

echo "📄 Deployment info saved to deployment/contracts.json"

# Optional: Run tests if requested
if [ "${1:-}" = "--test" ]; then
    echo ""
    echo "🧪 Running contract tests..."
    echo ""
    cargo test
    echo "✅ All tests completed!"
fi

echo "🎯 Build process completed successfully!"
