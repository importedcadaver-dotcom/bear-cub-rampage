// First-hunt coaching. No gates, timers or changes to gameplay rules.
export function createFieldGuide(completed = false) {
  return { enabled: !completed, moved: false, arrived: false, attacked: false, ate: false, rallied: false, sneaked: false, interacted: false, mapped: false };
}
export function fieldHint(guide, { quotaMet, nearMama, atHunt, points }) {
  if (!guide?.enabled) return '';
  if (quotaMet) return nearMama ? 'E · Visit Mama to collect your hunt reward.' : 'Hunt complete! Follow the gold marker home. M opens the map.';
  if (!guide.moved) return 'Point your mouse along the trail. Hold W to walk; A/D strafe, S backs up.';
  if (!guide.arrived && !atHunt) return 'Follow the gold arrow to Honey Creek. Shift sprints; M opens your map.';
  if (!guide.attacked) return 'Aim at a nearby target and click (or Space) to swipe.';
  if (!guide.ate) return 'Approach an available meal and press E (or right click). Eating heals and restores energy.';
  if (!guide.rallied) return 'Q · Rally Clover and Biscuit and scatter nearby visitors.';
  if (!guide.sneaked) return 'Hold C in tall grass to sneak. Swipe from cover to pounce.';
  if (points > 0) return 'T · Spend a skill point. Skills last for this run.';
  if (!guide.interacted) return 'E is also used to read signs, nuzzle a sibling or rest near cover.';
  return 'Keep hunting together. Defeats by any cub count toward the quota.';
}
