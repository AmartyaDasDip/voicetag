// The match of the guide: Chelsea v Liverpool, Premier League, Stamford Bridge, 5 December 2026 (1–0 at the time of
// the clip, 25:42 – 33:23 of the first half). Squads and shirt numbers from the published line-ups.
'use strict';
const TEAMS = {
  home: { name: 'Chelsea', short: 'CHE', color: '#3d7eff' },
  away: { name: 'Liverpool', short: 'LIV', color: '#ff4d5a' }
};
// starting eleven and substitutes: [number, name, position]
const HOME = [[1, 'Martínez', 'GK'], [2, 'Palestra', 'RB'], [34, 'Acheampong', 'CB'], [6, 'Colwill', 'CB'], [29, 'Chavarría', 'LB'], [25, 'Caicedo', 'DM'], [45, 'Lavia', 'DM'],
  [7, 'Neto', 'RW'], [10, 'Palmer', 'AM'], [17, 'Rogers', 'LW'], [18, 'Welbeck', 'ST'],
  [39, 'Penders', 'GK'], [27, 'Gusto', 'RB'], [3, 'Fofana', 'CB'], [4, 'Barco', 'LB'], [14, 'Henderson', 'DM'], [23, 'Quenda', 'RW'], [11, 'Gittens', 'LW'], [41, 'Estêvão', 'RW'], [22, 'Emegha', 'ST']];
const AWAY = [[1, 'Alisson', 'GK'], [33, 'Araújo', 'RB'], [4, 'Van Dijk', 'CB'], [5, 'Jacquet', 'CB'], [6, 'Kerkez', 'LB'], [8, 'Szoboszlai', 'CM'], [10, 'Mac Allister', 'CM'],
  [7, 'Wirtz', 'AM'], [23, 'Muñoz', 'RW'], [29, 'Barcola', 'LW'], [9, 'Isak', 'ST'],
  [25, 'Mamardashvili', 'GK'], [2, 'Gomez', 'CB'], [44, 'Chambers', 'CB'], [21, 'Tsimikas', 'LB'], [53, 'McConnell', 'CM'], [42, 'Nyoni', 'CM'], [14, 'Chiesa', 'RW'], [67, 'Koumas', 'RW'], [73, 'Ngumoha', 'LW']];
module.exports = { TEAMS, HOME, AWAY };
