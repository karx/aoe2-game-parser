"""Curated game specs the replay itself does not carry.

LOS: approximate DE *base* line of sight (tiles), no civ bonuses, no age/tech bonuses except the two
building techs applied in extract.py (Town Watch / Town Patrol). Edit freely; anything missing falls back
to DEFAULT_UNIT_LOS / DEFAULT_BUILDING_LOS. These feed the vision model, which is itself a proxy
(units are assumed to walk straight from their last known destination to their next one).
"""

DEFAULT_UNIT_LOS = 4
DEFAULT_BUILDING_LOS = 4
TOWN_WATCH_BONUS = 4        # +4 building LOS each (Town Watch, Town Patrol)

UNIT_LOS = {
    # economy / support
    'Villager': 4, 'Monk': 11, 'Missionary': 11, 'Trade Cart': 7, 'Fishing Ship': 5, 'Trade Cog': 6,
    'Transport Ship': 5,
    # scouts / light cav
    'Scout Cavalry': 4, 'Light Cavalry': 8, 'Hussar': 10, 'Winged Hussar': 10, 'Camel Scout': 4,
    'Eagle Scout': 6, 'Eagle Warrior': 6, 'Elite Eagle Warrior': 6,
    # cavalry
    'Knight': 4, 'Cavalier': 4, 'Paladin': 5, 'Camel Rider': 4, 'Heavy Camel Rider': 5, 'Imperial Camel Rider': 5,
    'Battle Elephant': 4, 'Elite Battle Elephant': 4, 'Steppe Lancer': 5, 'Elite Steppe Lancer': 5,
    'Shrivamsha Rider': 4, 'Elite Shrivamsha Rider': 4,
    # archers
    'Archer': 6, 'Crossbowman': 7, 'Arbalester': 7, 'Skirmisher': 6, 'Elite Skirmisher': 7,
    'Cavalry Archer': 5, 'Heavy Cavalry Archer': 6, 'Hand Cannoneer': 9, 'Longbowman': 9, 'Elite Longbowman': 10,
    'Elephant Archer': 7, 'Elite Elephant Archer': 7, 'Chakram Thrower': 6, 'Elite Chakram Thrower': 6,
    # infantry
    'Militia': 4, 'Man-at-Arms': 4, 'Long Swordsman': 4, 'Two-Handed Swordsman': 5, 'Champion': 5,
    'Spearman': 4, 'Pikeman': 4, 'Halberdier': 4, 'Ghulam': 4, 'Elite Ghulam': 4,
    # siege
    'Mangonel': 9, 'Onager': 10, 'Siege Onager': 10, 'Scorpion': 9, 'Heavy Scorpion': 9,
    'Battering Ram': 3, 'Capped Ram': 3, 'Siege Ram': 3, 'Trebuchet': 11, 'Trebuchet (Packed)': 11,
    'Bombard Cannon': 14, 'Armored Elephant': 3, 'Siege Elephant': 3,
    # navy
    'Galley': 7, 'War Galley': 8, 'Galleon': 9, 'Fire Galley': 5, 'Fire Ship': 5, 'Fast Fire Ship': 5,
    'Demolition Raft': 6, 'Demolition Ship': 6, 'Cannon Galleon': 15,
}

BUILDING_LOS = {
    'Town Center': 8, 'House': 2, 'Outpost': 10, 'Watch Tower': 10, 'Guard Tower': 10, 'Keep': 10,
    'Bombard Tower': 10, 'Castle': 11, 'Krepost': 9, 'Donjon': 10,
    'Barracks': 5, 'Archery Range': 5, 'Stable': 5, 'Siege Workshop': 5, 'Monastery': 6, 'Market': 6,
    'Blacksmith': 6, 'University': 6, 'Mill': 6, 'Lumber Camp': 6, 'Mining Camp': 6, 'Dock': 6,
    'Farm': 1, 'Palisade Wall': 1, 'Stone Wall': 1, 'Fortified Wall': 1, 'Gate': 6, 'Fish Trap': 1, 'Wonder': 8,
}

# Starting-unit object ids that are villagers (all gendered / tasked variants).
VILLAGER_OBJECT_IDS = {83, 293, 56, 57, 120, 121, 122, 123, 124, 214, 215, 216, 217, 218, 219, 220, 221, 222,
                       259, 354, 579, 581, 590, 592}

# Tech → category. Names not listed: an Age-up, a unit-line upgrade (tech name is also a unit name or
# starts with "Elite "), else 'unique' (castle/imperial UTs and civ-specific techs).
TECH_CAT = {}
for cat, names in {
    'eco': ['Loom', 'Wheelbarrow', 'Hand Cart', 'Double-Bit Axe', 'Bow Saw', 'Two-Man Saw', 'Horse Collar',
            'Heavy Plow', 'Crop Rotation', 'Gold Mining', 'Gold Shaft Mining', 'Stone Mining', 'Stone Shaft Mining',
            'Town Watch', 'Town Patrol', 'Coinage', 'Banking', 'Caravan', 'Guilds', 'Gillnets', 'Careening',
            'Dry Dock', 'Shipwright', 'Fishing Lines'],
    'smith': ['Forging', 'Iron Casting', 'Blast Furnace', 'Scale Mail Armor', 'Chain Mail Armor', 'Plate Mail Armor',
              'Scale Barding Armor', 'Chain Barding Armor', 'Plate Barding Armor', 'Fletching', 'Bodkin Arrow',
              'Bracer', 'Padded Archer Armor', 'Leather Archer Armor', 'Ring Archer Armor'],
    'univ': ['Masonry', 'Architecture', 'Ballistics', 'Chemistry', 'Siege Engineers', 'Murder Holes', 'Arrowslits',
             'Heated Shot', 'Treadmill Crane', 'Fortified Wall', 'Guard Tower', 'Keep', 'Bombard Tower'],
    'monk': ['Redemption', 'Atonement', 'Sanctity', 'Fervor', 'Faith', 'Illumination', 'Block Printing',
             'Theocracy', 'Heresy', 'Herbal Medicine', 'Devotion'],
    'mil': ['Bloodlines', 'Husbandry', 'Squires', 'Arson', 'Thumb Ring', 'Parthian Tactics', 'Supplies',
            'Gambesons', 'Conscription', 'Hoardings', 'Sappers', 'Spies/Treason', 'Spies', 'Treason',
            'Careening', 'Fast Fire Ship', 'Clinker Construction', 'Carvel Hull'],
}.items():
    for n in names:
        TECH_CAT[n] = cat
TECH_CATS = ['age', 'eco', 'smith', 'mil', 'unit', 'univ', 'monk', 'unique']


def tech_cat(name, unit_names):
    if name in TECH_CAT: return TECH_CAT[name]
    if name.endswith(' Age'): return 'age'
    if name in unit_names or name.startswith('Elite '): return 'unit'
    return 'unique'


# object_id → class for gaia start marks. Exact whole names from aocref 2.0.42.
# Oysters and Cow are on the allow-list and have no id in that dataset, so they are absent here.
GAIA_CLASS = {}
for _ids, _cat in (
    ((59, 69, 53, 455, 456, 457, 458, 1141), 'food'),          # bush, shore fish, perch, dorado, salmon, tuna, snapper, box turtles
    ((594, 65, 333, 48, 822, 936, 1301, 1139, 1060, 833, 1026, 1019, 1239, 305, 1245, 1142), 'hunt'),
    ((66,), 'gold'),                                           # Gold Mine
    ((102,), 'stone'),                                         # Stone Mine
    ((126, 812, 1029, 1031, 486), 'hostile'),                  # wolf, jaguar, lion, crocodile, bear
):
    for _i in _ids:
        GAIA_CLASS[_i] = _cat
