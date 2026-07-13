#!/usr/bin/env bash
set -euo pipefail

umask 077
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
temporary_root="$(mktemp -d "${TMPDIR:-/tmp}/beginningdb-cli-package.XXXXXX")"
trap 'rm -rf "${temporary_root}"' EXIT

pack_dir="${temporary_root}/pack"
prefix="${temporary_root}/prefix"
home="${temporary_root}/home"
cache="${temporary_root}/npm-cache"
mkdir -p "${pack_dir}" "${prefix}" "${home}" "${cache}"

pack_output="${temporary_root}/pack-output.txt"
(cd "${root}" && npm pack --json --pack-destination "${pack_dir}") >"${pack_output}"
package_file="$(node -e '
  const raw = require("node:fs").readFileSync(process.argv[1], "utf8");
  const marker = raw.lastIndexOf("\n[");
  const json = marker === -1 && raw.trimStart().startsWith("[")
    ? raw.trimStart()
    : raw.slice(marker + 1);
  const [pack] = JSON.parse(json);
  process.stdout.write(pack.filename);
' "${pack_output}")"
tarball="${pack_dir}/${package_file}"

HOME="${home}" npm_config_cache="${cache}" npm install \
  --global \
  --prefix "${prefix}" \
  --ignore-scripts \
  "${tarball}" >/dev/null

export HOME="${home}"
export PATH="${prefix}/bin:${PATH}"
test "$(bgng --version)" = "0.1.0"
test "$(bgdb --version)" = "0.1.0"
bgng ide profiles sync --help >/dev/null

installed_json="$(npm --prefix "${prefix}" list --global --depth=0 --json @beginningdb/cli)"
node -e '
  const tree = JSON.parse(process.argv[1]);
  const pkg = tree.dependencies?.["@beginningdb/cli"];
  if (pkg?.version !== "0.1.0") process.exit(1);
' "${installed_json}"

printf 'Verified clean install: @beginningdb/cli@0.1.0 (bgng, bgdb)\n'
