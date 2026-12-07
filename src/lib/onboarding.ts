// Spotlight tour: one stop per main control. `target` matches a data-tour attribute in App.jsx.
// Any change that adds a screen, tab or main control should add or update a stop here
// and the matching take-the-tour.md help guide.

export interface TourStep {
  id: string;
  target?: string; // data-tour value to spotlight; omit for a centred card
  tab?: string; // tab to open while this stop is showing
  title: string;
  body: string;
}

export const TOUR_SEEN_KEY = "lod-tour-seen";

export const TOUR_STEPS: TourStep[] = [
  { id: "welcome", title: "Welcome, Dungeoneer", body: "This quick tour shows what each tab does. Use Next, or Skip any time. You can replay it from Help & FAQ." },
  { id: "overview", target: "tab-overview", tab: "overview", title: "Overview", body: "Where the app opens. See Threat, Morale, food, every hero and what needs attention at a glance, then tap through to fix it. Charts of past dungeon trips sit at the bottom." },
  { id: "party", target: "tab-party", tab: "party", title: "Party", body: "Threat, Party Morale, food, coins, Optional Rules, experience awards and the session log all live here." },
  { id: "turn", target: "tab-turn", tab: "turn", title: "Turn", body: "Roll the start of each round, spend Action Points, draw initiative, take rests and manage light sources." },
  { id: "heroes", target: "tab-heroes", tab: "heroes", title: "Heroes", body: "Create and level heroes. Stats, gear, talents and every automatic bonus are worked out for you. A gold dot means Improvement Points to spend." },
  { id: "combat", target: "tab-combat", tab: "combat", title: "Combat", body: "Pick a hero and weapon to resolve hits, spells, prayers, scrolls, thrown potions and stat checks without the rulebook." },
  { id: "bestiary", target: "tab-bestiary", tab: "bestiary", title: "Bestiary", body: "Look up monsters and tap their traits for the rules text." },
  { id: "actions", target: "tab-actions", tab: "actions", title: "Actions", body: "Doors, chests, searching, levers, portcullises, bandages and looting corpses, with Action Points spent for you." },
  { id: "alchemy", target: "tab-alchemy", tab: "alchemy", title: "Alchemy", body: "Gather ingredients, harvest parts, learn recipes and mix potions. The Potion Guide lists what every potion does." },
  { id: "dice", target: "tab-dice", tab: "dice", title: "Dice", body: "Quick dice of every size and a loot roller for treasure." },
  { id: "reference", target: "tab-reference", tab: "reference", title: "Reference", body: "Rules tables at a glance, plus Help & FAQ and the full set of guides." },
  { id: "travel", target: "tab-travel", tab: "travel", title: "Travel", body: "Movement, rations, foraging, daily events, camping, inns and skirmishes between settlements and dungeons." },
  { id: "settlement", target: "tab-settlement", tab: "settlement", title: "Settlement", body: "Buy gear, sell loot, repair kit, rest at the inn and resolve Activities between quests." },
  { id: "guilds", target: "tab-guilds", tab: "guilds", title: "Guilds", body: "Learn spells and prayers, identify and charge magic items, buy alchemy supplies and run Crusades." },
  { id: "quest", target: "tab-quest", tab: "quest", title: "Quest", body: "Roll random quests and side quests, then tick off objectives as you play." },
  { id: "compendium", target: "tab-compendium", tab: "compendium", title: "Compendium", body: "Browse talents, perks, prayers, spells, special rules and legendary items, and add them to a hero." },
  { id: "lore", target: "tab-lore", tab: "lore", title: "Lore", body: "The world of Lorainia: places, races, factions, history and deities." },
  { id: "expansions", target: "tab-expansions", tab: "expansions", title: "Expansions", body: "Switch on The False Prophet or A New Beginning content and choose which parts to use." },
  { id: "campaigns", target: "tab-campaigns", tab: "campaigns", title: "Campaigns", body: "Keep several campaigns, and back up, export or restore them. Your data stays on this device." },
  { id: "whatsnew", target: "version-button", title: "What's new", body: "The version chip under the title opens the full changelog at any time. After an update, a short What's new card also appears once." },
  { id: "help", target: "help-button", title: "Help any time", body: "The ? button opens Help & FAQ and the guides. That's the tour finished. Good luck down there." },
];
