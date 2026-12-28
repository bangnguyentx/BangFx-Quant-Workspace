#!/usr/bin/env node
/**
 * THE FREE CHART (KLINECHARTS v10+) — AUTOMATED INPUTS SCHEMA & JS PARITY VALIDATOR
 * Usage: node tools/validate_tfc_schema.mjs <Inputs.json> [Indicator.js]
 * Prevents schema errors (wrong keys default/label, invalid type "number", missing options,
 * showPriceLabel, extendData mutation, Intl/getHours in loops, etc.) permanently.
 */
import fs from 'fs';

const VALID_TYPES = new Set([
  'int', 'float', 'bool', 'color', 'select', 'text',
  'time', 'session', 'symbol', 'timeframe', 'timezone'
]);
const STYLE_ONLY_TYPES = new Set(['color', 'lineStyle']);
const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(\s*,\s*[\d.]+)?\s*\))$/i;

function validateSchema(inpPath, jsPath = null) {
  const errors = [];
  const warnings = [];
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(inpPath, 'utf8'));
  } catch (e) {
    return { ok: false, errors: [`Invalid JSON in ${inpPath}: ${e.message}`], warnings };
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, errors: ['Inputs JSON root must be a non-empty array'], warnings };
  }

  const seenIds = new Set();
  for (let i = 0; i < raw.length; i++) {
    const it = raw[i];
    const tag = `item[${i}] (${it?.id || 'unknown'})`;
    if (!it || typeof it !== 'object' || Array.isArray(it)) {
      errors.push(`${tag}: must be an object`);
      continue;
    }
    if ('default' in it) errors.push(`${tag}: FORBIDDEN key "default" — MUST use "defval"`);
    if ('label' in it)   errors.push(`${tag}: FORBIDDEN key "label" — MUST use "name"`);
    if (typeof it.id !== 'string' || !it.id.trim()) errors.push(`${tag}: missing valid string "id"`);
    if (it.id === 'showPriceLabel') errors.push(`${tag}: FORBIDDEN id "showPriceLabel" (auto-created by platform)`);
    if (seenIds.has(it.id)) errors.push(`${tag}: duplicate id "${it.id}"`);
    seenIds.add(it.id);

    if (typeof it.name !== 'string' || !it.name.trim()) errors.push(`${tag}: missing valid string "name"`);
    if (!VALID_TYPES.has(it.type)) {
      errors.push(`${tag}: INVALID type "${it.type}" — allowed: ${[...VALID_TYPES].join(', ')}`);
    }
    if (!('defval' in it)) errors.push(`${tag}: missing required key "defval"`);

    // Type-specific validation
    if (it.type === 'int') {
      if (typeof it.defval !== 'number' || !Number.isInteger(it.defval)) {
        errors.push(`${tag}: type "int" requires integer defval, got ${JSON.stringify(it.defval)}`);
      }
    } else if (it.type === 'float') {
      if (typeof it.defval !== 'number' || !Number.isFinite(it.defval)) {
        errors.push(`${tag}: type "float" requires finite numeric defval`);
      }
    } else if (it.type === 'bool') {
      if (typeof it.defval !== 'boolean') errors.push(`${tag}: type "bool" requires boolean defval`);
    } else if (it.type === 'select') {
      if (!Array.isArray(it.options) || it.options.length === 0) {
        errors.push(`${tag}: type "select" requires non-empty "options" array`);
      } else if (!it.options.includes(it.defval)) {
        errors.push(`${tag}: select defval "${it.defval}" is NOT in options`);
      }
    } else if (it.type === 'color') {
      if (typeof it.defval !== 'string' || !COLOR_RE.test(it.defval.trim())) {
        errors.push(`${tag}: type "color" requires valid hex/rgb/rgba defval, got "${it.defval}"`);
      }
    }

    if (it.tab === 'style' && !STYLE_ONLY_TYPES.has(it.type)) {
      errors.push(`${tag}: tab "style" is ONLY allowed for color/lineStyle (not "${it.type}")`);
    }
  }

  // Optional 1:1 JS Cross-Check
  if (jsPath) {
    const js = fs.readFileSync(jsPath, 'utf8');
    if (js.includes('showPriceLabel')) errors.push('JS: forbidden "showPriceLabel" found');
    if (/\bIntl\b/.test(js)) errors.push('JS: forbidden "Intl" found');
    if (/\.(getHours|getMinutes|getDay|toLocaleString)\s*\(/.test(js)) {
      errors.push('JS: forbidden Date local-timezone getter (.getHours/.getDay/.toLocaleString) found');
    }
    if (/indicator\.extendData\s*=/.test(js) || /indicator\.extendData\.[a-zA-Z0-9_]+\s*=/.test(js)) {
      errors.push('JS: forbidden mutation of indicator.extendData found');
    }
    if (/Max\s*RR|MaxW/i.test(js)) errors.push('JS: forbidden Max RR / MaxW found (must use Avg RR)');
    if (!/return\s+false\s*;/.test(js)) errors.push('JS: draw() must return false when figures are defined');
    if (!/ctx\.save\s*\(\)/.test(js) || !/ctx\.restore\s*\(\)/.test(js) || !/ctx\.setLineDash\s*\(\s*\[\s*\]\s*\)/.test(js)) {
      errors.push('JS: draw() must call ctx.save(), ctx.setLineDash([]), and ctx.restore()');
    }

    // Verify 1:1 every Input id is read in JS
    for (const id of seenIds) {
      const re = new RegExp(`\\binp\\.${id}\\b|\\['${id}'\\]|\\["${id}"\\]|\\b${id}\\b`);
      if (!re.test(js)) {
        errors.push(`JS 1:1 PARITY MISMATCH: input id "${id}" from Inputs.json is NEVER read in ${jsPath}`);
      }
    }
    // Also verify JS parses cleanly as a factory function
    try {
      const factory = new Function(js);
      const obj = factory();
      if (!obj || typeof obj.calc !== 'function' || typeof obj.draw !== 'function') {
        errors.push('JS: factory must return object with calc() and draw() functions');
      }
    } catch (e) {
      errors.push(`JS syntax/factory error: ${e.message}`);
    }
  }

  return { ok: errors.length === 0, count: raw.length, errors, warnings };
}

const inpArg = process.argv[2];
const jsArg  = process.argv[3] || null;
if (!inpArg) {
  console.error('Usage: node tools/validate_tfc_schema.mjs <Inputs.json> [Indicator.js]');
  process.exit(2);
}

const res = validateSchema(inpArg, jsArg);
if (res.ok) {
  console.log(`[TFC SCHEMA VALIDATOR PASS] ${inpArg} (${res.count} inputs verified 1:1${jsArg ? ' + JS docs/04 PASS' : ''})`);
  process.exit(0);
} else {
  console.error(`[TFC SCHEMA VALIDATOR FAIL] ${inpArg}:`);
  for (const e of res.errors) console.error('  - ' + e);
  process.exit(1);
}
