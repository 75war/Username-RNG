// Real first names the Username RNG can roll, lowercase, 2 to 9 letters. Common given names only, never a full name.
const LIST = `
al bo ed jo ty aj cj
amy ana ann ava ben bob dan eli eva ian ivy jay joe kai kim leo lia liz max mia noa ray rex roy sam sky tom zoe
adam aiden alex anna aria axel beau cole dana dean ella emma eric erin evan finn gabe gina hana hugo iris ivan jack jade jake jane jean jess joel john jose juan june kate kyle lara leah leon liam lily lisa lola luca lucy luke mara mark maya mila milo mina nate nick nina noah nora omar owen paul rhea rosa rose ruby ryan sara sean seth tara theo tina troy vera zara zane
aaron abby alice amber angel asher bella brian bruno carla chase chloe clara david diana dylan edgar elena ellie emily ethan felix fiona freya grace hazel henry irene isaac isla james jason jenny julia karen kevin laura layla lewis lilly linda logan louis lucas maria mason megan molly nancy naomi oscar paige peter piper poppy riley robin sarah scott simon sofia sonia stella tessa tyler wendy wyatt
adrian alexis amelia andrea andrew ariana arthur aubrey austin brooke caleb carlos carmen claire connor daisy damian daniel delilah dominic edward elijah elliot gianna hannah harper hunter isabel jasper jordan joseph joshua julian justin kayden landon leilani lillian lorenzo marcus martin mateo maxine nathan nicole nolan olivia parker rachel rowan samuel santos selena sergio sophia steven taylor thomas victor violet vivian willow xavier yasmin
abigail addison anthony aurora bianca brandon bridget cameron camila caroline charlie cynthia deborah dorothy eleanor everett florence gabriel genesis georgia giselle harmony isabella jackson jocelyn jonathan josephine katelyn kenneth lincoln luciana madison matthew melanie michael miranda natalie natalia patrick penelope phoebe raymond rebecca richard ronald scarlett serenity sienna spencer stephen timothy valerie vanessa veronica victoria vincent william zachary
adriana angelina annabelle beatrice benjamin brittany cassandra catherine charlotte christian christina elizabeth evangeline francesca frederick genevieve gwendolyn jacqueline jeremiah katherine madeleine margaret nathaniel nicholas santiago savannah sebastian stephanie theodore valentina
`;
const NAMES = {};
const NAME_SET = new Set();
for (const n of LIST.split(/\s+/)) {
  if (!/^[a-z]{2,9}$/.test(n) || NAME_SET.has(n)) continue;
  NAME_SET.add(n); (NAMES[n.length] = NAMES[n.length] || []).push(n);
}
module.exports = { NAMES, NAME_SET };
