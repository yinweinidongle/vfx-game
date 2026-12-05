import { epicDropChance } from './GearData.js';
import { TAICHU_UNLOCK_LEVEL } from './Progression.js';
import { cleanLootMotion, createLootMotion, serializeLootMotion } from './LootMotion.js';
import { isLand } from './GameData.js';

export const ABYSS_BOOK = { name: '深渊挑战书', color: '#ff8dc8', price: 5000, icon: 7, level: TAICHU_UNLOCK_LEVEL };
export const ABYSS_ENTRY_COST = 10;
export const ABYSS_BOOK_DROP_CAP = 24;

export function readAbyssBooks(value) {
  return Number.isSafeInteger(value) ? Math.max(0, value) : 0;
}

export function buyAbyssBooks(state, quantity) {
  if (quantity !== 1 && quantity !== ABYSS_ENTRY_COST) return false;
  const price = ABYSS_BOOK.price * quantity;
  if (state.save.gold < price || !state.gear.canTrade()) return false;
  state.save.gold -= price;
  state.save.abyssBooks += quantity;
  state.saveDirty = true;
  return true;
}

export function dropAbyssBook(state, enemy, misses) {
  const level = state.save.level;
  if (level < ABYSS_BOOK.level || state.random() >= epicDropChance(enemy, misses, level)) return;
  const live = state.drops.filter(drop => drop.alive && drop.abyssBook);
  if (live.length >= ABYSS_BOOK_DROP_CAP) collectAbyssBook(state, live[0], true);
  const lootId = state.save.nextLootId++;
  const motion = createLootMotion(enemy.x, enemy.z, lootId, 2);
  state.drops.push({lootId, x:enemy.x, z:enemy.z, age:0, alive:true, abyssBook:true, ...motion});
  state.emit('abyssBookDrop', {x:enemy.x, z:enemy.z, color:ABYSS_BOOK.color});
}

export function collectAbyssBook(state, drop, banked = false) {
  if (!drop.alive || !drop.abyssBook) return;
  drop.alive = false;
  state.save.abyssBooks++;
  state.saveDirty = true;
  if (!banked) state.emit('abyssBookPickup');
}

export function readGroundBooks(raw, reserved) {
  const result = [];
  if (!Array.isArray(raw)) return result;
  for (const drop of raw) {
    if (result.length >= ABYSS_BOOK_DROP_CAP) break;
    const id = drop?.lootId;
    if (!Number.isSafeInteger(id) || id < 1 || reserved.has(id) ||
        !Number.isFinite(drop.x) || !Number.isFinite(drop.z) || !isLand(drop.x, drop.z, .1)) continue;
    reserved.add(id);
    result.push({...cleanLootMotion(drop), lootId:id, x:drop.x, z:drop.z,
      age:Math.min(119, Math.max(0, Number(drop.age) || 0)), abyssBook:true});
  }
  return result;
}

export function serializeGroundBooks(drops) {
  return drops.filter(drop => drop.alive && drop.abyssBook).slice(0, ABYSS_BOOK_DROP_CAP)
    .map(drop => serializeLootMotion(drop));
}
