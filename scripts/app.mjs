#!/usr/bin/env node
// `npm run app` starts here. Plain JavaScript on purpose: it checks that Node and
// the course's dependencies are ready BEFORE loading the TypeScript server, so a
// missing `npm install` gives you a clear message instead of a cryptic error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const major = Number(process.versions.node.split('.')[0]);
if (major < 22) {
  console.error(`\nThe course app needs Node.js 22 or newer, and you have ${process.version}.`);
  console.error('Install the current LTS version (lesson 00.2 shows how), then try again.\n');
  process.exit(1);
}

const required = ['tsx', 'vite', 'express', 'react', 'react-router', '@tanstack/react-query', 'marked', 'shiki', 'tailwindcss'];
const missing = required.filter((name) => !fs.existsSync(path.join(ROOT, 'node_modules', name, 'package.json')));
if (missing.length > 0) {
  console.error("\nThe course app's dependencies aren't installed yet.");
  console.error(`(Missing: ${missing.join(', ')}.)\n`);
  console.error('In this folder, run:\n');
  console.error('  npm install\n');
  console.error('then `npm run app` again. You need to do this after every `git pull` that changes package.json.\n');
  process.exit(1);
}

// Teach Node to load TypeScript files, then start the server.
const { register } = await import('tsx/esm/api');
register();
await import(pathToFileURL(path.join(ROOT, 'app', 'server', 'main.ts')).href);
