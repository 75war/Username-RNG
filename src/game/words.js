// The words the Username RNG can roll. One big list, lowercase letters only, 2 to 9 letters. It is sorted into buckets by length when this file loads,
// so you can add words anywhere in the list and in any order. Duplicates, other lengths and anything with a stray character are dropped.
// Keep it friendly: nothing rude, no brand names, no real people.

const LIST = `
ad ah am an as at ax be by do go ha he hi if in is it me my no of oh ok on or ox pi so to up us we ya yo
ace aim air ant ape arc arm art ash axe bat bay bee bit bow box bug cab cap car cat cod cog cow cub cup dew dig dog dot eel egg elf elk elm emu eye
fan fig fin fir fix fly fog fox fun gap gem gig gum hat hen hex hub ice ink ion ivy jab jam jar jet jig joy key kit lab lap lid log map mat mob mud
net nut oak oar oat orb owl pad paw pea pen pie pig pin pit pod pop pot pup ram ray rib rod rug rum saw sea shy ski sky sly spy sun tab tan tea tin
tip toe top toy tub urn van vat vet vow wag wax web wig win wit yak yam zap zen zip zoo dad mom wow pep nun did eve tot
acid aero ally atom aura axis bake bane bark bash beam bear beat bird bite blue boat bold bolt bone book boom boot born brew bulb burn byte cage cake
calm camp cane cape card cart cave chip city clan claw clay clue coal coat code coin cold cone cool cord core cove crab crew crow cube curl dame dark
dart dash dawn deer desk dice dino dive dock dome door dove down draw drum dual dusk dust echo edge epic face fade fair fang farm fate fawn fern fire
fish flag flip flow foam folk fork form fort frog fuel gale game gate gear gift glow goat gold gulf hail hare hawk haze heal heat helm hero hike hill
hive hold home hood hope horn hunt husk iron isle jade jazz jolt jump kelp king kite knot lake lamp land lava leaf lens lime link lion lock loft lone
loop lord lore luck lung lynx maze mesh mint mist moon moss moth myth nest nova oath onyx opal orca pack palm park path peak pine plum pond quad rage
rain rank reef rift ring rise road roar rock rose ruby rune rush sage sail salt sand seal seed silk slim snow soar sock soul spin star stem surf swan
swim tail talk tank team tide tomb tone tool trap tree true tune turf twin vale vast veil vibe vine void volt wake wall wave wild wind wing wolf wood
wren yarn yoga zest zone deed noon peep sees toot mega giga nano ogre mage monk bard loot boss raid
amber angel apple arena arrow aroma beach beacon berry blade blaze bliss bloom blues bonus boost brave breeze brook candy canyon cargo chase cheer chess
cliff cloud clover cobra comet coral coyote crane crown cyber dagger daisy dream drift droid eagle ember fairy feast fiery flame flare flash fleet flint
flock flora focus forge fruit ghost giant glade glaze gleam globe grace grain grand grape gravy great grove guard guide haven heart heron honey horse
hotel hound human hyena hydra hyper image jewel joker jolly judge juice karma kiwi knack knight koala lance laser latte layer lemon level light lilac
llama logic lotus lucky lunar magic mango maple march marsh medal mocha model money moose motor mount mouse music nerve night noble north novel nugget
ocean olive onion opera orbit otter ounce paint panda panel paper party peace peach pearl pedal penny phase piano pilot pitch pixel pizza plain plane
plant plaza point polar power prime pulse punch queen quest quick quiet radar radio rally ranch rapid raven reach realm rebel relay ridge river robin
robot rocky rogue round royal rusty sable saint salad scale scarf scene scout shade shark sharp shell shine shore sight silly skate skill slate sleek
sleep slice slide smart smile smoke snake solar solid sonic sound space spark speed spice spike spine spirit spoon sport spray squad stack staff stage
stamp stand stark start steam steel steep stone storm story strap straw stream strike strong sugar sunny super surge swamp sweet swift sword table
talon taste tiger toast token topaz torch totem touch tower toxic trace track trade trail train treat trend trial tribe trick troll trout truck trust
tulip turbo twist ultra union unity upper urban vapor vault vigor viper vivid vocal voice wagon waltz watch water whale wheat wheel whisk wield windy
witch world wrath yacht young youth zebra zesty
anchor animal anvil arctic arrow artist aurora autumn badger banner basket beaver beetle bishop blazer blossom bonnet border bounce breeze bridge bronze
bubble bucket buffalo bundle butter button cactus camera candle cannon canopy captain carbon carpet castle cattle cavern center cereal chance change
charge cherry chrome circle cipher clever clinic closet cobalt cobweb coffee comfort compass copper cosmic cosmos cotton cougar cowboy cradle cricket
crimson crystal custom dagger dancer dapper daring dazzle desert detour dragon dynamo eclipse elder ember empire energy engine escape eternal fabric
falcon famous fashion feather ferret fierce finder fiesta fisher flavor flight flower flying forest fossil fought freeze frozen fusion future galaxy
gallop garden garnet gecko gentle geyser glider glitch global goblin golden gopher gravel griffin grizzly guitar hammer harbor hawker hazel healer
helmet herald hermit hidden hollow hunter iceberg iguana impact indigo island jaguar jersey jigsaw jungle kettle kernel kitten ladder lagoon lantern
legend leopard lizard locket locust magnet mantle marble marine marlin master meadow meteor mighty mirror mission modern monkey mortal mystic native
nebula needle nimble nitro nomad ocelot online orange orchid origin oxygen paddle palace pamper parrot patrol pebble pelican pepper phantom photon
pigeon pirate planet plasma pledge plunge pocket poetry poison polish potion prairie puzzle python quartz quiver rabbit racing radiant raptor rascal
rattle reaper record remedy rescue ribbon riddle rocket rustic saddle safari sailor salmon sample sapphire savage scroll season secret sensor shadow
shield signal silent silver simple sketch sleepy slumber sniper socket sparrow spider spiral splash spring sprite squash squire stable statue steady
stellar sticker stormy stream strike studio summit sunset surfer swallow symbol tablet talent target temple tender theory throne thrive ticket timber
tinder tomato tongue tornado trader travel trophy tunnel turtle twilight unique unseen vacuum valley vector velvet vendor venom verbal victor viking
violet virtual vision voyage walnut walrus wander warden warrior wasp weasel whisper wicked wicker wild willow window winter wizard wonder wraith
yellow zenith zephyr zipper
abyssal acrobat admiral against alchemy alligator ambition android antelope archery arrival asteroid assassin atlantic avalanche backpack balance
bandit barbarian basilisk battery behemoth beloved blizzard blossom blueberry bluebird boulder brigade brilliant buccaneer butterfly campfire
canyon captain cardinal carousel catapult cavalier celestial centaur champion chariot charming chestnut chimney chimera clarity cloudy cobblestone
colossus comet commando compass concord conqueror constant cosmonaut courage crescent crocodile crusader cyclone cyclops daredevil darkness daybreak
daylight defender destiny diamond dinosaur discover dolphin doorway dragonfly drifter eclipse electric elephant emerald enchant endless evening
evergreen explorer farmland fearless festival fireball firefly fireside flamingo flashing fortress fortune freedom frontier galactic gallery gazelle
gentle giraffe gladiator glacier glimmer goldfish gorilla graphite gravity guardian hamster handsome harpoon harvest hedgehog helmet heritage
highland horizon hurricane illusion infinity inferno island javelin jellyfish journey kangaroo kingdom kraken labyrinth landmark leviathan
lifeline lighthouse lightning limitless lionheart lollipop lucidity mammoth marathon mariner maverick mercury meteoric midnight minotaur mistral
moonbeam moonlight moonrise mountain mustang mystical navigate neutron nightfall nightmare nirvana notebook obsidian odyssey oldschool optimist
oracle orchestra outlaw outpost panther paradox paragon pegasus penguin phoenix pilgrim pinnacle platinum platypus polaris porcupine prairie
prophet pyramid quantum quicksand radiance rainbow rampage reactor redstone reindeer renegade ricochet rooftop sandstorm scorpion seahorse sentinel
shipwreck skeleton skyline snowfall snowflake sorcerer spaceship spectrum spotlight starfish stardust starlight stealth sundown sunflower sunlight
sunshine sunrise supernova survivor swiftly talisman tempest thunder tigress titanium tortoise trailblazer treasure trident triumph tundra twilight
typhoon umbrella universe valiant vampire vanguard velocity venture victory village visitor volcano voyager wanderer warlock waterfall werewolf
whirlpool wildfire windmill wolfpack wondrous wrangler yearning zeppelin
level radar civic kayak madam refer rotor racecar stats tenet solos minim sagas
adventure barricade blackbird boomerang bulldozer cardboard carnivore cartwheel clockwork cornfield cranberry cyberpunk daydream dreamland drumstick
earthling eggplant fairytale fantastic fireplace flashback flashlight footprint framework gingerbread goldenrod greenhouse hailstorm hammerhead
heartbeat hourglass icebreaker jackrabbit limelight lumberjack moonstone nightwing northwind paperclip pineapple playhouse raincloud raspberry
riverbank sandpiper snowstorm sparkling spearmint starburst steamboat tangerine toadstool treehouse turquoise windstorm wolfhound xylophone
yesterday sweetheart silverback shortcake songbirds stonehenge sunbeams thundercat tradewind whirlwind wildcats windshield warhammer wavecrest
bookworm champagne chestnut cinnamon cupcake daylily doughnut eyeglass fireworks fishbowl lifeboat lionfish magnolia marigold mushroom pinwheel
popcorn pumpkin redwood rosemary saturday seashell songbird starship sundance sunburst timeless vanquish wildcat zucchini lemonade moonrise
basement bayonet beehive bonfire brigade bubbles buzzard cabaret calypso canvas carnival cashmere chalice chamber channel chariot chicken chimney
cinders citadel climber cobbler coliseum compete cookies copycat corsair cottage crafted crawler crooked crowded cruiser crusade cutlass dancing
dasher decoy deluxe diesel digital diploma dolphin drawing dreamer drizzle drummer dugout dwarves earthen echoing eleven emblem enigma epoch
factory fadeout fathom feline fellow fetch fiddle filter finale finish fleece flicker flurry flyer foggy folder forged fragile friend frosty gadget
gambit gateway gather giggle gizmo glassy gleeful glider glossy gnome goggles gospel gossip granite gravity gremlin grumpy guarded hatchet haunted
hazard hickory hoopla hornet hotshot humble hustle iconic igloo inkwell insight jackal jackpot jester jingle jumper junior justice keeper kernel
kindred kitchen knotty lagoons larkspur lassie latent legion lively lobster lonely lookout lucent lumen lustrous madcap magnum mammal mariner
marvel mascot meander melody mellow mentor merlin mingle minnow mirage mischief mobile molten moment monarch moonshot mosaic muffin mumble mutiny
mystery nautical nectar nickel nobody nocturne noodle nutmeg oasis oddball officer ongoing opaque opulent oriole orphan outback outpost oyster
pageant pandora panorama parade passage pasture patriot peanut pennant phoenix picnic pioneer plucky plunder polaris pounce prelude prowler
pumpkin puppet quasar quibble quicken radium ragged rampart random rapture ravine reckon refuge regal remote rhythm riptide rooster rumble
rugged sailing sanctum sandbar savvy scatter schooner scooter scrappy seeker serene shaman shimmer shuffle sidekick sierra sizzle skipper skyward
slender smitten snappy snuggle soaring solemn sparkle spectre spooky sprint steeple sterling stitch stoked strider stunning sturdy subtle sunken
swagger swanky tactic tallest tandem tangle tavern thistle thorny thunder tickle tidal tiller timid tinsel toasty tonic topple tourist trance
trapper tremor trinket tripod trusty tumble turret tuxedo twinkle upbeat uproar utopia vagabond vanilla vapour vengeful venture verdant vessel
vintage vortex waffle wallow wander wasted wavy wealth weekend whimsy wicket wigwam wildly willful wisdom wistful wobble wolfpack woodland
wrangle wriggle yodel zealot zigzag
`;

const WORDS = { 2: [], 3: [], 4: [], 5: [], 6: [], 7: [], 8: [], 9: [] };
const WORD_SET = new Set();
for (const w of LIST.split(/\s+/)) {
  if (!/^[a-z]{2,9}$/.test(w) || WORD_SET.has(w)) continue;
  WORD_SET.add(w);
  WORDS[w.length].push(w);
}

module.exports = { WORDS, WORD_SET };
