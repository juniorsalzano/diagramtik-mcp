/**
 * Mermaid diagram types supported by DiagramTik, with an example and the pitfalls
 * that most often break the syntax. Examples are the standard Mermaid samples
 * DiagramTik ships with.
 */

export interface DiagramType {
  id: string;
  name: string;
  keyword: string;
  summary: string;
  example: string;
  tips: readonly string[];
}

export const DIAGRAM_TYPES: readonly DiagramType[] = [
  {
    id: "flowchart",
    name: "Flowchart",
    keyword: "flowchart",
    summary: "Processes, decisions and system flows (nodes and arrows).",
    example: `flowchart TD
    A[Christmas] -->|Get money| B(Go shopping)
    B --> C{Let me think}
    C -->|One| D[Laptop]
    C -->|Two| E[iPhone]
    C -->|Three| F[fa:fa-car Car]
  `,
    tips: [
      "Start with a direction: `flowchart TD` (top-down) or `flowchart LR` (left-right).",
      "Quote labels that contain parentheses, colons or brackets: `A[\"Retry (3x)\"]`.",
      "Shapes: `[box]`, `(rounded)`, `{decision}`, `[(database)]`, `{{hexagon}}`.",
      "Edge labels go between pipes: `A -->|approved| B`; dotted edges use `-.->`.",
      "Node ids cannot contain spaces; avoid the bare word `end` as an id.",
    ],
  },
  {
    id: "class",
    name: "Class",
    keyword: "classDiagram",
    summary: "Classes, attributes, methods and their relationships.",
    example: `classDiagram
    Animal <|-- Duck
    Animal <|-- Fish
    Animal <|-- Zebra
    Animal : +int age
    Animal : +String gender
    Animal: +isMammal()
    Animal: +mate()
    class Duck{
      +String beakColor
      +swim()
      +quack()
    }
    class Fish{
      -int sizeInFeet
      -canEat()
    }
    class Zebra{
      +bool is_wild
      +run()
    }
  `,
    tips: [
      "Inheritance is `Parent <|-- Child`; composition `*--`; aggregation `o--`; association `-->`.",
      "Declare members inside braces: `class Order { +String id +pay() }`.",
      "Visibility prefixes: `+` public, `-` private, `#` protected, `~` package.",
      "Generics use tildes, not angle brackets: `List~Order~`.",
    ],
  },
  {
    id: "sequence",
    name: "Sequence",
    keyword: "sequenceDiagram",
    summary: "Messages exchanged between participants over time.",
    example: `sequenceDiagram
    Alice->>+John: Hello John, how are you?
    Alice->>+John: John, can you hear me?
    John-->>-Alice: Hi Alice, I can hear you!
    John-->>-Alice: I feel great!
  `,
    tips: [
      "Declare participants first to control their order: `participant API`.",
      "Solid arrow for calls `A->>B: msg`, dashed for replies `B-->>A: ok`.",
      "Use `alt` / `else` / `end`, `opt ... end` and `loop ... end` for branches and retries.",
      "Activate a participant with `+`/`-` on the arrow: `A->>+B: call` and `B-->>-A: reply`.",
      "Avoid semicolons in message text; they end the statement.",
    ],
  },
  {
    id: "er",
    name: "Entity Relationship",
    keyword: "erDiagram",
    summary: "Database entities, their attributes and cardinality.",
    example: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : includes
    CUSTOMER {
      string id
      string name
      string email
    }
    ORDER {
      string id
      date orderDate
      string status
    }
    PRODUCT {
      string id
      string name
      float price
    }
    ORDER_ITEM {
      int quantity
      float price
    }
  `,
    tips: [
      "Relationship syntax: `CUSTOMER ||--o{ ORDER : places` (label after the colon is required).",
      "Cardinality marks: `||` exactly one, `o|` zero or one, `}o` zero or more, `}|` one or more.",
      "Attributes go in braces as `type name`: `ORDER { string id PK  decimal total }`.",
      "Entity names cannot contain spaces; use underscores or hyphens.",
    ],
  },
  {
    id: "state",
    name: "State",
    keyword: "stateDiagram-v2",
    summary: "States of an entity and the transitions between them.",
    example: `stateDiagram-v2
    [*] --> Still
    Still --> [*]
    Still --> Moving
    Moving --> Still
    Moving --> Crash
    Crash --> [*]
  `,
    tips: [
      "Use `stateDiagram-v2`.",
      "`[*]` is the start or end state: `[*] --> Pending` and `Settled --> [*]`.",
      "Label transitions after a colon: `Pending --> Approved : authorized`.",
      "Composite states use braces: `state Processing { ... }`.",
    ],
  },
  {
    id: "mindmap",
    name: "Mindmap",
    keyword: "mindmap",
    summary: "Ideas branching from a central topic.",
    example: `mindmap
  root((mindmap))
    Origins
      Long history
      ::icon(fa fa-book)
      Popularisation
        British popular psychology author Tony Buzan
    Research
      On effectiveness<br/>and features
      On Automatic creation
        Uses
            Creative techniques
            Strategic planning
            Argument mapping
    Tools
      Pen and paper
      Mermaid
  `,
    tips: [
      "Hierarchy is defined only by indentation; keep it consistent.",
      "The first node is the root, e.g. `root((Payments))`.",
    ],
  },
  {
    id: "architecture",
    name: "Architecture",
    keyword: "architecture-beta",
    summary: "Cloud and service architecture with groups and icons.",
    example: `architecture-beta
    group api(cloud)[API]

    service db(database)[Database] in api
    service disk1(disk)[Storage] in api
    service disk2(disk)[Storage] in api
    service server(server)[Server] in api

    db:L -- R:server
    disk1:T -- B:server
    disk2:T -- B:db
  `,
    tips: [
      "Services: `service api(server)[API] in backend`; groups: `group backend(cloud)[Backend]`.",
      "Edges name the sides they connect (T, B, L, R): `db:L -- R:server`; use `-->` for an arrow.",
    ],
  },
  {
    id: "block",
    name: "Block",
    keyword: "block-beta",
    summary: "Blocks laid out in columns, with full control of placement.",
    example: `block-beta
columns 1
  db(("DB"))
  blockArrowId6<["&nbsp;&nbsp;&nbsp;"]>(down)
  block:ID
    A
    B["A wide one in the middle"]
    C
  end
  space
  D
  ID --> D
  C --> D
  style B fill:#969,stroke:#333,stroke-width:4px
  `,
    tips: [
      "Set the grid with `columns 3`; blocks fill it left to right.",
    ],
  },
  {
    id: "c4",
    name: "C4",
    keyword: "C4Context",
    summary: "C4 model diagrams: context, containers and components.",
    example: `C4Context
    title System Context diagram for Internet Banking System
    Person(customerA, "Banking Customer A", "A customer of the bank, with personal bank accounts.")
    System(SystemAA, "Internet Banking System", "Allows customers to view information about their bank accounts, and make payments.")
    System_Ext(SystemE, "Mainframe Banking System", "Stores all of the core banking information about customers, accounts, transactions, etc.")
    System_Ext(SystemC, "E-mail system", "The internal Microsoft Exchange e-mail system.")

    Rel(customerA, SystemAA, "Uses")
    Rel(SystemAA, SystemE, "Uses")
    Rel(SystemAA, SystemC, "Sends e-mails", "SMTP")
    Rel(SystemC, customerA, "Sends e-mails to")
  `,
    tips: [
      "Use `Person(...)`, `System(...)`, `Container(...)` and `Rel(from, to, \"label\")`.",
    ],
  },
  {
    id: "gantt",
    name: "Gantt",
    keyword: "gantt",
    summary: "Project schedules with tasks, durations and dependencies.",
    example: `gantt
    title A Gantt Diagram
    dateFormat YYYY-MM-DD
    section Section
        A task          :a1, 2014-01-01, 30d
        Another task    :after a1, 20d
    section Another
        Task in Another :2014-01-12, 12d
        another task    :24d
  `,
    tips: [
      "Set `dateFormat YYYY-MM-DD` before the tasks.",
      "Task syntax: `Task name :id, 2026-01-05, 3d`.",
      "Depend on another task with `after id`: `Deploy :d1, after t2, 1d`.",
      "Group tasks with `section Name`.",
    ],
  },
  {
    id: "git",
    name: "Git",
    keyword: "gitGraph",
    summary: "Git branches, commits and merges.",
    example: `gitGraph
    commit
    branch develop
    checkout develop
    commit
    commit
    checkout main
    merge develop
    commit
    branch feature
    checkout feature
    commit
    checkout main
    merge feature
  `,
    tips: [
      "Use `commit`, `branch name`, `checkout name` and `merge name` in order.",
    ],
  },
  {
    id: "kanban",
    name: "Kanban",
    keyword: "kanban",
    summary: "Kanban board with columns and cards.",
    example: `kanban
  Todo
    [Create Documentation]
    docs[Create Blog about the new diagram]
  [In progress]
    id6[Create renderer so that it works in all cases. We also add some extra text here for testing purposes.]
  id9[Ready for deploy]
    id8[Design grammar]@{ assigned: 'knsv' }
  id10[Ready for test]
    id4[Create parsing tests]@{ ticket: MC-2038, assigned: 'K.Sveidqvist', priority: 'High' }
  id11[Done]
    id5[define getData]
    id2[Title of diagram is more than 100 chars when user duplicates diagram with 100 char]@{ ticket: MC-2036, priority: 'Very High'}
  `,
    tips: [
      "Columns are top-level lines; cards are indented below their column.",
    ],
  },
  {
    id: "packet",
    name: "Packet",
    keyword: "packet-beta",
    summary: "Network packet layouts by bit ranges.",
    example: `packet-beta
0-15: "Source Port"
16-31: "Destination Port"
32-63: "Sequence Number"
64-95: "Acknowledgment Number"
96-99: "Data Offset"
100-105: "Reserved"
106: "URG"
107: "ACK"
108: "PSH"
109: "RST"
110: "SYN"
111: "FIN"
112-127: "Window"
128-143: "Checksum"
144-159: "Urgent Pointer"
160-191: "(Options and Padding)"
192-255: "Data (variable length)"
  `,
    tips: [
      "Each line is a bit range and a label: `0-15: \"Source Port\"`.",
    ],
  },
  {
    id: "pie",
    name: "Pie",
    keyword: "pie",
    summary: "Proportions of a whole.",
    example: `pie title Pets adopted by volunteers
    "Dogs" : 386
    "Cats" : 85
    "Rats" : 15
  `,
    tips: [
      "Each slice is `\"Label\" : value`; add `title ...` on the first line.",
    ],
  },
  {
    id: "quadrant",
    name: "Quadrant",
    keyword: "quadrantChart",
    summary: "Items plotted on two axes split into four quadrants.",
    example: `quadrantChart
    title Reach and engagement of campaigns
    x-axis Low Reach --> High Reach
    y-axis Low Engagement --> High Engagement
    quadrant-1 We should expand
    quadrant-2 Need to promote
    quadrant-3 Re-evaluate
    quadrant-4 May be improved
    Campaign A: [0.3, 0.6]
    Campaign B: [0.45, 0.23]
    Campaign C: [0.57, 0.69]
    Campaign D: [0.78, 0.34]
    Campaign E: [0.40, 0.34]
    Campaign F: [0.35, 0.78]
  `,
    tips: [
      "Points use values from 0 to 1: `Item A: [0.3, 0.6]`.",
    ],
  },
  {
    id: "radar",
    name: "Radar",
    keyword: "radar-beta",
    summary: "Compare several series across the same axes.",
    example: `radar-beta
    title Grades
    axis m["Math"], s["Science"], e["English"]
    axis h["History"], g["Geography"], a["Art"]
    curve a["Alice"]{85, 90, 80, 70, 75, 90}
    curve b["Bob"]{70, 75, 85, 80, 90, 85}
    max 100
    min 0
  `,
    tips: [
      "Declare `axis` names first, then one `curve` per series.",
    ],
  },
  {
    id: "requirement",
    name: "Requirement",
    keyword: "requirementDiagram",
    summary: "Requirements and the elements that satisfy them.",
    example: `requirementDiagram

    requirement test_req {
    id: 1
    text: the test text.
    risk: high
    verifymethod: test
    }

    element test_entity {
    type: simulation
    }

    test_entity - satisfies -> test_req
  `,
    tips: [
      "Link with relationships such as `element - satisfies -> requirement`.",
    ],
  },
  {
    id: "sankey",
    name: "Sankey",
    keyword: "sankey-beta",
    summary: "Flows between stages, with widths proportional to value.",
    example: `sankey-beta
Agricultural 'waste',Bio-conversion,124.729
Bio-conversion,Liquid,0.597
Bio-conversion,Losses,26.862
Bio-conversion,Solid,280.322
Bio-conversion,Gas,81.144
Biofuel imports,Liquid,35
Biomass imports,Solid,35
Coal imports,Coal,11.606
Coal reserves,Coal,63.965
Coal,Solid,75.571
  `,
    tips: [
      "Each line is CSV: `source,target,value`.",
    ],
  },
  {
    id: "timeline",
    name: "Timeline",
    keyword: "timeline",
    summary: "Events in chronological order.",
    example: `timeline
    title History of Social Media Platform
    2002 : LinkedIn
    2004 : Facebook
         : Google
    2005 : YouTube
    2006 : Twitter
  `,
    tips: [
      "Each line is `period : event`; extra events for the same period start with `:`.",
    ],
  },
  {
    id: "treemap",
    name: "Treemap",
    keyword: "treemap-beta",
    summary: "Hierarchical data as nested rectangles.",
    example: `treemap-beta
"Category A"
    "Item A1": 10
    "Item A2": 20
"Category B"
    "Item B1": 15
    "Item B2": 25
`,
    tips: [
      "Hierarchy comes from indentation; leaves carry a value: `\"Item\": 10`.",
    ],
  },
  {
    id: "journey",
    name: "User Journey",
    keyword: "journey",
    summary: "Steps a user takes, with a satisfaction score per step.",
    example: `journey
    title My working day
    section Go to work
      Make tea: 5: Me
      Go upstairs: 3: Me
      Do work: 1: Me, Cat
    section Go home
      Go downstairs: 5: Me
      Sit down: 5: Me
  `,
    tips: [
      "Task syntax: `Task name: score: Actor` with scores from 1 to 5.",
    ],
  },
  {
    id: "xy",
    name: "XY",
    keyword: "xychart-beta",
    summary: "Line and bar charts on x and y axes.",
    example: `xychart-beta
    title "Sales Revenue"
    x-axis [jan, feb, mar, apr, may, jun, jul, aug, sep, oct, nov, dec]
    y-axis "Revenue (in $)" 4000 --> 11000
    bar [5000, 6000, 7500, 8200, 9500, 10500, 11000, 10200, 9200, 8500, 7000, 6000]
    line [5000, 6000, 7500, 8200, 9500, 10500, 11000, 10200, 9200, 8500, 7000, 6000]
  `,
    tips: [
      "Declare `x-axis` and `y-axis`, then `bar [...]` and/or `line [...]` series.",
    ],
  },
];

export function findDiagramType(id: string): DiagramType | undefined {
  const wanted = id.trim().toLowerCase();
  return DIAGRAM_TYPES.find((type) => type.id === wanted);
}
