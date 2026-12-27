import { Snowflake } from "discord.js";

export interface MazeLocation {
    r: number,
    c: number
}

export type MazeItemName = 'trap' | 'boulder' | 'seal' | 'key' | 'star' | 'charge' | 'blink' | 'blueshell' | 'dynamite' | 'tollbooth' | 'leap';

export interface MazeLine {
    from: MazeLocation,
    to: MazeLocation,
    /**
     * Render this line under players if falsy, over players if truthy.
     */
    over?: boolean,
    /**
     * The type of line to render.
     */
    special?: 'warp' | 'red' | 'rainbow'
}

export interface MazePlayerState {
    r: number,
    c: number,
    /**
     * Integer value representing the rank of this player.
     * Each player should have a unique value, and all values should be consecutive beginning at 1.
     */
    // rank: number,
    /**
     * The approximate remaining cost to reach the goal from the player's current position.
     */
    costToGoal: number,
    displayName: string,
    points: number,
    multiplier?: number,
    items?: Partial<Record<MazeItemName, number>>,
    itemOffers?: MazeItemName[],
    finished?: boolean,
    stuns?: number,
    invincible?: boolean,
    /** Where the player started their turn. */
    originLocation?: MazeLocation,
    /** Where the player was on the previous action. */
    previousLocation?: MazeLocation,
    warped?: boolean
}

export interface AbstractGameState<T extends GameType> {
    readonly type: T,
    readonly season: number,
    readonly winners: Snowflake[],
    acceptingDecisions?: true,
    decisions: Record<Snowflake, string[]>,
    turn: number
}

export interface MazeGameState extends AbstractGameState<'MAZE'> {
    action: number,
    rows: number,
    columns: number
    map: number[][],
    goal: MazeLocation,
    homeStretch?: boolean,
    doorwayCosts: Record<string, number>,
    /** Value of coins on each tile. */
    coinValues?: Record<string, number>,
    trapOwners: Record<string, Snowflake>,
    /** Tollbooths on the map by location. */
    // TODO: Refactor this and other placeables by having placed entities map
    tollbooths?: Record<string, {
        ownerId: Snowflake,
        toll: number
    }>,
    /** Dynamite on the map by location. */
    dynamite?: Record<string, {
        ownerId: Snowflake,
        /** Number of actions until detonation. */
        ttl: number
    }>,
    players: Record<Snowflake, MazePlayerState>,
    lines: MazeLine[],
    /**
     * Current active punch-duel between multiple players.
     */
    duel?: {
        userIds: Snowflake[],
        /** The current wager per player, may increase in the case of draws. */
        wager: number
    }
    // TODO: Temp property to test features for next season
    usingBetaFeatures?: boolean
}

export interface IslandPlayerState {
    displayName: string,
    points: number,
    /** Number of votes this player was given this turn, not including any bonuses. */
    baseVotes?: number,
    incomingVotes?: number,
    eliminated?: true,
    locked?: true,
    finalRank?: number,
    mayGrantImmunity?: true,
    /** Once populated, this player's vote is revealed in the render. */
    revealedTarget?: Snowflake,
    /** Number of actual votes to be shown in the render. */
    revealedVotes?: number,
    // If the player granted immunity to themselves, this will be their own user ID
    immunityGrantedBy?: Snowflake,
    /** List of players who voted for this player this turn. */
    assailants?: Snowflake[],
    /** List of players who voted for this player last turn. Once eliminated, this list is frozen. */
    lastAssailants?: Snowflake[]
}

export interface IslandGameState extends AbstractGameState<'ISLAND'> {
    numToBeEliminated: number,
    players: Record<Snowflake, IslandPlayerState>,
    /** Mapping from locked user ID to the ID of the user they're voting for. This is used for the collective audience vote. */
    lockedVotes: Record<Snowflake, Snowflake>
    /** ID of the player that the audience collectively picked. */
    revealedAudiencePick?: Snowflake
}

export interface ArenaGameState extends AbstractGameState<'ARENA'> {
    // TODO: Fill this in
}

export interface MasterpiecePlayerState {
    displayName: string,
    points: number,
    // If true, then this player can still choose one of these special actions
    maySell?: true,
    mayForceAuction?: true
}

export interface MasterpiecePieceState {
    value: number,
    name: string,
    // Snowflake -> owner ID, false -> unsold, true -> sold
    owner: Snowflake | boolean,
    // If true, this piece will be sold during the next game update
    toBeSold?: true
}

export interface MasterpieceAuctionState {
    pieceId: string,
    bid: number,
    bidder?: Snowflake,
    active?: true
}

export interface MasterpieceGameState extends AbstractGameState<'MASTERPIECE'> {
    readonly players: Record<Snowflake, MasterpiecePlayerState>,
    readonly pieces: Record<string, MasterpiecePieceState>,
    readonly auctions: {
        bank?: MasterpieceAuctionState,
        private?: MasterpieceAuctionState
    },
    // If true, all pieces should be sold off and revealed
    finalReveal?: true,
    // ID of the piece being offered in the "silent auction"
    silentAuctionPieceId?: string,
}

export type Masterpiece2ItemType = 'sneaky-peek' | 'random-peek' | 'sell' | 'buy' | 'force' | 'smudge';
export type Masterpiece2AuctionType = 'bank' | 'private';

export interface Masterpiece2PlayerState {
    displayName: string,
    points: number,
    // Items persist throughout the entire season
    items?: Partial<Record<Masterpiece2ItemType, number>>,
    // If present, this player will buy a piece from the bank during the next game update
    buying?: { price: number }
}

export interface Masterpiece2PieceState {
    value: number,
    name: string,
    // Path of the BLOB containing this file's image
    imageUrl: string,
    // User ID of whoever uploaded this piece
    artist: Snowflake,
    // Snowflake -> owner ID, false -> unsold, true -> sold
    owner: Snowflake | boolean,
    // If true, anyone who peeks at this piece will see a lower value
    smudged?: true,
    // If true, this piece will be sold during the next game update
    toBeSold?: true
}

export interface Masterpiece2AuctionState {
    pieceId: string,
    // Description of this auction, NOT the title of the piece
    description: string,
    type: Masterpiece2AuctionType,
    bid: number,
    bidder?: Snowflake,
    previousBidder?: Snowflake,
    /** If true, this auction can be bidded on / interacted with. */
    active?: true,
    /** Who forced this piece into auction. */
    forcedBy?: Snowflake
}

export interface Masterpiece2GameState extends AbstractGameState<'MASTERPIECE_2'> {
    readonly players: Record<Snowflake, Masterpiece2PlayerState>,
    readonly pieces: Record<string, Masterpiece2PieceState>,
    // Active/queued auctions keyed by piece ID
    readonly auctions: Record<string, Masterpiece2AuctionState>,
    // If true, all pieces should be sold off and revealed
    finalReveal?: true,
    // ID of the piece being offered in the "silent auction"
    silentAuctionPieceId?: string,
    // Pending rewards that have yet to be claimed by contest winners
    pendingRewards?: {
        // Queue of remaining players who have yet to claim a reward (only the first player may claim at any given moment)
        players: Snowflake[],
        // Remaining rewards that may be claimed
        options: Masterpiece2ItemType[]
    },
    // Data for the first week initial setup phase, wiped once complete
    setup?: {
        // How many piece submission warnings are given before starting the voting process
        warningsLeft: number,
        // First step: Players upload their own pieces
        // Second step: Vote on randomly assigned pieces
        voting?: Record<Snowflake, {
            // IDs of the pieces this user may vote on
            pieceIds: string[],
            // IDs of their favorite, second-favorite, and least-favorite pieces (if populated, this user has voted)
            picks: { most?: string, second?: string, least?: string }
        }>
    }
}

export interface RiskPlayerState {
    displayName: string,
    points: number,
    newTroops?: number,
    color?: string,
    troopIcon?: string,
    maySelectCustomTroopIcon?: true,
    // If true, this player won the weekly contest prize (processed and deleted at each turn start)
    weeklyPrize?: true,
    /** If true, this user is able to stage an insurrection this week. */
    mayInsurrect?: true,
    // If true, this player has successfully captured at least one territory since the beginning of the last turn
    captureBonus?: true,
    // Represents the order in which this player was eliminated (e.g. 0 = eliminated first)
    eliminationIndex?: number,
    eliminator?: Snowflake,
    /** List of players that this player has betrayed (staged an insurrection against). */
    betrayed?: Snowflake[],
    /** Mapping of players that this player has supported, in terms of number of reinforcements donated (includes self). */
    supported?: Record<Snowflake, number>,
    /** Total number of kills by this player throughout the season. */
    kills?: number,
    /** Total number of deaths by this player throughout the season. */
    deaths?: number
}

export interface RiskTerritoryState {
    owner?: Snowflake,
    troops: number,
    // How many deaths have occurred at this territory regardless of owner
    deaths?: number,
    /** List of unlockable connections from this territory that have been unlocked. Represented as territory IDs. */
    unlockedConnections?: string[]
}

export interface RiskMovementData {
    from: string,
    to: string,
    // Note that the quantity is only the target quantity of a conflict, it may not be the actual quantity used
    quantity: number
}

export interface RiskConflictAgentData {
    readonly userId: Snowflake,
    readonly territoryId: string,
    readonly initialTroops: number,
    troops: number
}

export interface RiskConflictState {
    // The attacker at the front of the list is the next one to be processed
    readonly attackers: RiskConflictAgentData[],
    // If omitted, then this conflict is a "circular" or "symmetric" conflict with no defenders
    defender?: RiskConflictAgentData,
    /** The number of kills by each user in this conflict. If a user has multiple attack prongs, those get counted together. */
    readonly kills: Record<Snowflake, number>,
    // The number of attackers at the time of conflict creation (this shouldn't change even if attackers are removed)
    readonly initialProngs: number,
    /** IDs of all the initial participating attackers, with no duplicates. */
    readonly initialAttackerIds: Snowflake[]
}

export interface RiskPlannedAttack {
    readonly id: string,
    readonly userId: Snowflake,
    readonly attack: RiskMovementData,
    actualQuantity: number
}

export interface RiskGameState extends AbstractGameState<'RISK'> {
    readonly players: Record<Snowflake, RiskPlayerState>,
    readonly territories: Record<string, RiskTerritoryState>,
    draft?: Record<Snowflake, { available?: true, timestamp: number}>,
    // The following are used for categorized decisions that can only be added via interactions
    addDecisions?: Record<Snowflake, string[]>,
    attackDecisions?: Record<Snowflake, RiskMovementData[]>,
    moveDecisions?: Record<Snowflake, RiskMovementData>,
    insurrectDecisions?: Record<Snowflake, string>,
    // At the beginning of the game update, the attack decisions are deleted and processed into one indexable map
    plannedAttacks?: Record<string, RiskPlannedAttack>,
    // This represents the current conflict being processed
    currentConflict?: RiskConflictState,
    /** If specified, this message should be sent when users are making their next decision. */
    announcement?: string
}

export type CandyLandBasicColor = 'R' | 'O' | 'Y' | 'G' | 'B' | 'P' | 'K' | 'W';
export type CandyLandCardColor = CandyLandBasicColor | 'L' | 'D' | 'X';
export type CandyLandSpaceColor = CandyLandBasicColor | 'L' | 'START' | 'END';

export interface CandyLandPlayerState {
    displayName: string,
    points: number,
    /**
     * Index of the space this player is occupying.
     */
    location: number
}

export interface CandyLandCardData {
    color: CandyLandCardColor,
    variant: number,
    /** If true, this card is shiny. */
    shiny?: true,
    /** If true, this card is a negative. */
    negative?: true
}

export interface CandyLandWeeklyCard {
    card: CandyLandCardData,
    log: string[],
    trade?: Snowflake
}

export interface CandyLandGameState extends AbstractGameState<'CANDYLAND'> {
    readonly players: Record<Snowflake, CandyLandPlayerState>,
    // Turn-specific info
    cards: Record<Snowflake, CandyLandWeeklyCard>,
    spaces: CandyLandSpaceColor[]
}

export interface ClassicGameState extends AbstractGameState<'CLASSIC'> {
    halloween?: true,
    // Goal as determined by a point threshold
    goal: number,
    // Goal as determined by a timestamp (the day on which the season should end)
    endDate: number,
    points: Record<Snowflake, number>,
    actionPointDiffs: Record<Snowflake, number>,
    names: Record<Snowflake, string>,
    revealedActions: Record<Snowflake, string>,
}

export type GameType = 'CLASSIC' | 'MAZE' | 'ISLAND' | 'MASTERPIECE' | 'MASTERPIECE_2' | 'RISK' | 'CANDYLAND' | 'ARENA';

export type GameState = ClassicGameState | MazeGameState | IslandGameState | MasterpieceGameState | Masterpiece2GameState | RiskGameState | CandyLandGameState | ArenaGameState;
