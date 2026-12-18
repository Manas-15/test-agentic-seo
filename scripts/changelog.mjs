#!/usr/bin/env node
// Writes CHANGELOG.md from git commit subjects.
//   node scripts/changelog.mjs                    refresh the Unreleased section
//   node scripts/changelog.mjs --release 0.2.0    cut version 0.2.0 and bump package.json
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = 'CHANGELOG.md';
const PACKAGE = 'package.json';
const SECTIONS = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];
const WORD_TO_SECTION = {
  feat: 'Added',
  add: 'Added',
  added: 'Added',
  fix: 'Fixed',
  fixed: 'Fixed',
  bugfix: 'Fixed',
  remove: 'Removed',
  removed: 'Removed',
  delete: 'Removed',
  drop: 'Removed',
  revert: 'Removed',
  deprecate: 'Deprecated',
  deprecated: 'Deprecated',
  security: 'Security',
};
const SKIP = /^(Merge |Initial commit|Release )/;
const HEADER = `# Changelog

All notable changes to AgenticSEO are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file is generated from git commit subjects by \`scripts/changelog.mjs\`. Each change lands in one section: **Added** for a new feature, **Fixed** for an issue that was addressed, **Changed**, **Removed** or **Deprecated**. Start a commit subject with the verb (\`Add ...\`, \`Fix ...\`, \`Remove ...\`) or a type prefix (\`feat:\`, \`fix:\`), and it reads correctly here without editing.

To cut a release, run \`npm run release -- <version>\`.`;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function parseSubject(subject) {
  // "feat(scope): add x" uses the type prefix; "Add x" is classified by its first word.
  const typed = subject.match(/^(\w+)(?:\([^)]*\))?!?:\s+(.+)$/);
  const word = (typed ? typed[1] : subject.split(/\s+/)[0]).toLowerCase();
  const text = typed ? typed[2] : subject;
  return {
    section: WORD_TO_SECTION[word] ?? 'Changed',
    text: capitalize(text.replace(/\.$/, '')),
  };
}

// The public changelog is for customers, so admin-only work is left out. A subject like "Fix titles; admin table polish" keeps only the first part.
function withoutAdminParts(subject) {
  return subject
    .split(/;\s*/)
    .filter((part) => !/\badmin(s|istrator)?\b/i.test(part))
    .join('; ');
}

function commitsSince(base) {
  const range = base ? `${base}..HEAD` : 'HEAD';
  const log = git('log', '--no-merges', '--pretty=%h%x09%s', range);
  if (!log) return [];
  return log
    .split('\n')
    .map((line) => {
      const [hash, ...rest] = line.split('\t');
      return { hash, subject: rest.join('\t') };
    })
    .map((commit) => ({ ...commit, subject: withoutAdminParts(commit.subject) }))
    .filter((commit) => commit.subject && !SKIP.test(commit.subject));
}

function renderSections(commits) {
  const groups = Object.fromEntries(SECTIONS.map((name) => [name, []]));
  for (const commit of commits) {
    const { section, text } = parseSubject(commit.subject);
    groups[section].push(`- ${text} (${commit.hash})`);
  }
  return SECTIONS.filter((name) => groups[name].length)
    .map((name) => `### ${name}\n\n${groups[name].join('\n')}\n`)
    .join('\n')
    .trimEnd();
}

// Released versions, newest first. Everything from the first version heading down is kept as written.
function readReleases() {
  if (!existsSync(FILE)) return '';
  const text = readFileSync(FILE, 'utf8');
  const start = text.search(/^## \[(?!Unreleased\])/m);
  return start === -1 ? '' : text.slice(start).trimEnd();
}

const args = process.argv.slice(2);
const releaseAt = args.indexOf('--release');
const version = releaseAt === -1 ? null : args[releaseAt + 1];
if (releaseAt !== -1 && !/^\d+\.\d+\.\d+$/.test(version ?? '')) {
  console.error('Usage: npm run release -- <major.minor.patch>   (for example 0.2.0)');
  process.exit(1);
}

const releases = readReleases();
// Each release records the commit it was cut from, so the next run starts after it.
const marker = releases.match(/<!-- release: \S+ commit:([0-9a-f]+) -->/);
const commits = commitsSince(marker ? marker[1] : null);

if (version && commits.length === 0) {
  console.error('No changes since the last release. Nothing to release.');
  process.exit(1);
}

const unreleased = commits.length ? renderSections(commits) : '_Nothing yet._';
const parts = [HEADER];

if (version) {
  const date = new Date().toISOString().slice(0, 10);
  const head = git('rev-parse', '--short', 'HEAD');
  parts.push(`## [Unreleased]\n\n_Nothing yet._`);
  parts.push(`## [${version}] - ${date}\n<!-- release: ${version} commit:${head} -->\n\n${unreleased}`);

  const pkg = readFileSync(PACKAGE, 'utf8').replace(/"version": "[^"]*"/, `"version": "${version}"`);
  writeFileSync(PACKAGE, pkg);
} else {
  parts.push(`## [Unreleased]\n\n${unreleased}`);
}

if (releases) parts.push(releases);
writeFileSync(FILE, `${parts.join('\n\n')}\n`);

if (version) {
  console.log(`Wrote ${FILE} with version ${version} (${commits.length} changes) and set ${PACKAGE} to ${version}.`);
  console.log('Next, review the file, then run:');
  console.log(`  git add CHANGELOG.md package.json`);
  console.log(`  git commit -m "Release ${version}"`);
  console.log(`  git tag -a v${version} -m "Release ${version}"`);
} else {
  console.log(`Wrote ${FILE}: ${commits.length} unreleased change(s).`);
}
