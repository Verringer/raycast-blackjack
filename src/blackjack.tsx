import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { useCachedState } from "@raycast/utils";
import { useRef, useState } from "react";

type Suit = "♠" | "♥" | "♦" | "♣";
type Rank = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A";

interface Card {
  suit: Suit;
  rank: Rank;
  value: number;
}

type GameState = "home" | "playing";

const SUITS: Suit[] = ["♠", "♥", "♦", "♣"];
const RANKS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const WAGER_STEP = 25;

function clampWager(wager: number, chips: number): number {
  if (chips <= 0) return 0;
  const min = Math.min(WAGER_STEP, chips);
  if (wager < min) return min;
  if (wager > chips) return chips;
  return wager;
}

function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      let value = parseInt(rank);
      if (rank === "A") value = 11;
      else if (["J", "Q", "K"].includes(rank)) value = 10;
      deck.push({ suit, rank, value });
    }
  }
  return shuffle(deck);
}

function shuffle(deck: Card[]): Card[] {
  const newDeck = [...deck];
  for (let i = newDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newDeck[i], newDeck[j]] = [newDeck[j], newDeck[i]];
  }
  return newDeck;
}

function calculateHandValue(hand: Card[]): number {
  let value = hand.reduce((acc, card) => acc + card.value, 0);
  let aces = hand.filter((card) => card.rank === "A").length;
  while (value > 21 && aces > 0) {
    value -= 10;
    aces -= 1;
  }
  return value;
}

export default function Command() {
  const [deck, setDeck] = useState<Card[]>([]);
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [gameState, setGameState] = useState<GameState>("home");
  const [message, setMessage] = useState("Press 'Deal Cards' to start!");
  const [chips, setChips] = useCachedState<number>("chips", 1000);
  const [wager, setWager] = useCachedState<number>("wager", 100);
  const [showLabels, setShowLabels] = useCachedState<boolean>("showLabels", true);
  const [selectedItemId, setSelectedItemId] = useState("new-game");
  const selectionLockUntil = useRef(0);

  const forceSelect = (id: string) => {
    selectionLockUntil.current = Date.now() + 140;
    setSelectedItemId(id);
    setTimeout(() => setSelectedItemId(id), 0);
    setTimeout(() => setSelectedItemId(id), 70);
  };

  const startNewGame = () => {
    if (chips <= 0) {
      setGameState("home");
      setMessage("No chips left. Reset chips to continue.");
      return;
    }

    if (chips < wager) {
      setGameState("home");
      setMessage(`Not enough chips for a ${wager} chip wager. Lower wager or reset chips.`);
      return;
    }

    const newDeck = createDeck();
    const pHand = [newDeck.pop()!, newDeck.pop()!];
    const dHand = [newDeck.pop()!, newDeck.pop()!];

    setDeck(newDeck);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setGameState("playing");
    setMessage("Your turn!");
    forceSelect("hit");

    const playerValue = calculateHandValue(pHand);
    if (playerValue === 21) {
      endGame("Blackjack! You win!", pHand, dHand);
    }
  };

  const hit = () => {
    if (gameState !== "playing") return;
    forceSelect("hit");

    const newDeck = [...deck];
    const newCard = newDeck.pop()!;
    const newHand = [...playerHand, newCard];

    setDeck(newDeck);
    setPlayerHand(newHand);

    const value = calculateHandValue(newHand);
    if (value > 21) {
      endGame("Bust! You lose.", newHand, dealerHand);
    } else if (value === 21) {
      stand(newHand);
    }
  };

  const stand = (finalPlayerHand = playerHand) => {
    if (gameState !== "playing") return;
    forceSelect("hit");
    playDealerTurn(finalPlayerHand);
  };

  const playDealerTurn = (currentPlayerHand: Card[]) => {
    const currentDealerHand = [...dealerHand];
    const currentDeck = [...deck];

    const playerValue = calculateHandValue(currentPlayerHand);

    while (calculateHandValue(currentDealerHand) < 17) {
      const newCard = currentDeck.pop()!;
      currentDealerHand.push(newCard);
    }

    setDeck(currentDeck);
    setDealerHand(currentDealerHand);

    const dealerValue = calculateHandValue(currentDealerHand);

    if (dealerValue > 21) {
      endGame("Dealer busts! You win!", currentPlayerHand, currentDealerHand);
    } else if (dealerValue > playerValue) {
      endGame("Dealer wins!", currentPlayerHand, currentDealerHand);
    } else if (dealerValue < playerValue) {
      endGame("You win!", currentPlayerHand, currentDealerHand);
    } else {
      endGame("Push (Tie)!", currentPlayerHand, currentDealerHand);
    }
  };

  const endGame = (msg: string, pHand: Card[], dHand: Card[]) => {
    setGameState("home");
    setMessage(msg);
    setPlayerHand(pHand);
    setDealerHand(dHand);

    setChips((current = 1000) => {
      let next = current;
      if (msg.includes("Blackjack") || msg.includes("You win") || msg.includes("Dealer busts")) next = current + wager;
      if (msg.includes("Bust! You lose.") || msg.includes("Dealer wins!")) next = Math.max(0, current - wager);
      setWager((currentWager = 100) => clampWager(currentWager, next));
      return next;
    });
  };

  const resetChips = () => {
    setChips(1000);
    setWager(100);
    setMessage("Chips reset to 1000.");
  };

  const increaseWager = () => {
    if (gameState !== "home") return;
    setWager((current = 100) => clampWager(current + WAGER_STEP, chips));
  };

  const decreaseWager = () => {
    if (gameState !== "home") return;
    setWager((current = 100) => clampWager(current - WAGER_STEP, chips));
  };

  const allIn = () => {
    if (gameState !== "home") return;
    setWager(chips);
  };

  const suitColor = (suit: Suit) => (suit === "♥" || suit === "♦" ? "#d23f31" : "#111827");

  const CARD_WIDTH = 72;
  const CARD_HEIGHT = 100;
  const CARD_GAP = 10;

  const renderCardSvg = (card: Card, x: number, y: number, hidden = false) => {
    if (hidden) {
      return `
      <rect x="${x}" y="${y}" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="12" fill="#f3f4f6" stroke="#cbd5e1" stroke-width="2" />
      <rect x="${x + 8}" y="${y + 8}" width="${CARD_WIDTH - 16}" height="${CARD_HEIGHT - 16}" rx="8" fill="#dbeafe" />
      <text x="${x + CARD_WIDTH / 2}" y="${y + CARD_HEIGHT / 2 + 8}" text-anchor="middle" font-family="ui-sans-serif, system-ui" font-size="28" fill="#1e40af">🂠</text>
      `;
    }

    const color = suitColor(card.suit);
    return `
    <rect x="${x}" y="${y}" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" />
    <text x="${x + 10}" y="${y + 24}" font-family="ui-sans-serif, system-ui" font-size="16" font-weight="700" fill="${color}">${card.rank}</text>
    <text x="${x + CARD_WIDTH / 2}" y="${y + CARD_HEIGHT / 2 + 10}" text-anchor="middle" font-family="ui-sans-serif, system-ui" font-size="32" fill="${color}">${card.suit}</text>
    <text x="${x + CARD_WIDTH - 8}" y="${y + CARD_HEIGHT - 12}" text-anchor="end" font-family="ui-sans-serif, system-ui" font-size="16" font-weight="700" fill="${color}">${card.rank}</text>
    `;
  };

  const renderHandSvg = (hand: Card[], y: number, hideFirstCard = false) => {
    if (hand.length === 0) return "";
    return hand
      .map((card, index) => {
        const x = 10 + index * (CARD_WIDTH + CARD_GAP);
        return renderCardSvg(card, x, y, hideFirstCard && index === 0);
      })
      .join("\n");
  };

  const playerValue = calculateHandValue(playerHand);
  const dealerValue = calculateHandValue(dealerHand);
  const dealerTotalText = gameState === "playing" ? "?" : String(dealerValue);
  const maxCards = Math.max(playerHand.length, dealerHand.length, 2);
  const boardWidth = Math.max(360, 20 + maxCards * CARD_WIDTH + (maxCards - 1) * CARD_GAP);
  const rowTop = 28;
  const rowBottom = 176;
  const boardHeight = 290;
  const boardSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="${boardWidth}" height="${boardHeight}" viewBox="0 0 ${boardWidth} ${boardHeight}">
    ${
      showLabels
        ? `
    <rect x="6" y="4" width="100" height="22" rx="4" fill="#ffffff" stroke="#000000" stroke-width="1" />
    <text x="12" y="20" font-family="ui-sans-serif, system-ui" font-size="13" font-weight="700" fill="#000000">Dealer (${dealerTotalText})</text>
    `
        : ""
    }
    ${renderHandSvg(dealerHand, rowTop, gameState === "playing")}
    ${
      showLabels
        ? `
    <rect x="6" y="154" width="100" height="22" rx="4" fill="#ffffff" stroke="#000000" stroke-width="1" />
    <text x="12" y="170" font-family="ui-sans-serif, system-ui" font-size="13" font-weight="700" fill="#000000">You (${playerValue})</text>
    `
        : ""
    }
    ${renderHandSvg(playerHand, rowBottom)}
  </svg>
  `;
  const boardImageUri = `data:image/svg+xml;utf8,${encodeURIComponent(boardSvg)}`;

  const markdown = `
![Blackjack Hands](${boardImageUri})

| ${message} | Chips ${chips} · Wager ${wager} |
| :-- | --: |
  `;

  const detail = <List.Item.Detail markdown={markdown} />;
  const isPlaying = gameState === "playing";
  const isHome = gameState === "home";

  const actionPanel = (primary: "hit" | "stand" | "new" | "wager-up" | "wager-down" | "wager-all-in" | "reset") => (
    <ActionPanel>
      <ActionPanel.Section>
        {primary === "hit" && isPlaying && (
          <Action title="Hit" onAction={hit} shortcut={{ modifiers: [], key: "return" }} />
        )}
        {primary === "stand" && isPlaying && (
          <Action title="Stand" onAction={() => stand()} shortcut={{ modifiers: [], key: "return" }} />
        )}
        {primary === "new" && !isPlaying && (
          <Action title="Deal Cards" onAction={startNewGame} shortcut={{ modifiers: [], key: "return" }} />
        )}
        {primary === "wager-up" && isHome && (
          <Action title="Increase Wager" onAction={increaseWager} shortcut={{ modifiers: [], key: "return" }} />
        )}
        {primary === "wager-down" && isHome && (
          <Action title="Decrease Wager" onAction={decreaseWager} shortcut={{ modifiers: [], key: "return" }} />
        )}
        {primary === "wager-all-in" && isHome && (
          <Action title="Wager All in" onAction={allIn} shortcut={{ modifiers: [], key: "return" }} />
        )}
        {primary === "reset" && isHome && (
          <Action title="Reset Chips" onAction={resetChips} shortcut={{ modifiers: [], key: "return" }} />
        )}

        {isPlaying && primary !== "hit" && <Action title="Hit" onAction={hit} shortcut={{ modifiers: [], key: "h" }} />}
        {isPlaying && primary !== "stand" && (
          <Action title="Stand" onAction={() => stand()} shortcut={{ modifiers: [], key: "s" }} />
        )}
        {!isPlaying && primary !== "new" && (
          <Action title="Deal Cards" onAction={startNewGame} shortcut={{ modifiers: [], key: "n" }} />
        )}
        {isHome && primary !== "wager-up" && (
          <Action title="Increase Wager" onAction={increaseWager} shortcut={{ modifiers: ["cmd"], key: "arrowUp" }} />
        )}
        {isHome && primary !== "wager-down" && (
          <Action title="Decrease Wager" onAction={decreaseWager} shortcut={{ modifiers: ["cmd"], key: "arrowDown" }} />
        )}
        {isHome && primary !== "wager-all-in" && (
          <Action title="Wager All in" onAction={allIn} shortcut={{ modifiers: ["cmd"], key: "a" }} />
        )}
      </ActionPanel.Section>

      <ActionPanel.Section title="Settings">
        <Action
          title={showLabels ? "Hide Hand Labels" : "Show Hand Labels"}
          onAction={() => setShowLabels((prev) => !prev)}
          icon={showLabels ? Icon.EyeDisabled : Icon.Eye}
          shortcut={{ modifiers: ["cmd", "shift"], key: "l" }}
        />
      </ActionPanel.Section>

      {isHome && (
        <ActionPanel.Section title="Danger Zone">
          <Action
            title="Reset Chips"
            onAction={resetChips}
            shortcut={{ modifiers: ["cmd", "shift"], key: "r" }}
            style={Action.Style.Destructive}
            icon={Icon.Trash}
          />
        </ActionPanel.Section>
      )}
    </ActionPanel>
  );

  return (
    <List
      isShowingDetail
      selectedItemId={selectedItemId}
      onSelectionChange={(id) => {
        if (!id) return;
        if (Date.now() < selectionLockUntil.current) return;
        setSelectedItemId(id);
      }}
    >
      {isPlaying ? (
        <>
          <List.Item id="hit" icon={Icon.PlusCircle} title="Hit" detail={detail} actions={actionPanel("hit")} />
          <List.Item id="stand" icon={Icon.CheckCircle} title="Stand" detail={detail} actions={actionPanel("stand")} />
        </>
      ) : (
        <>
          <List.Item id="new-game" icon={Icon.Play} title="Deal Cards" detail={detail} actions={actionPanel("new")} />
          {chips > 0 ? (
            <>
              <List.Item
                id="increase-wager"
                icon={Icon.ChevronUp}
                title={`Increase Wager (+${WAGER_STEP})`}
                detail={detail}
                actions={actionPanel("wager-up")}
              />
              <List.Item
                id="decrease-wager"
                icon={Icon.ChevronDown}
                title={`Decrease Wager (-${WAGER_STEP})`}
                detail={detail}
                actions={actionPanel("wager-down")}
              />
              <List.Item
                id="all-in"
                icon={Icon.Bolt}
                title="All In"
                detail={detail}
                actions={actionPanel("wager-all-in")}
              />
            </>
          ) : (
            <List.Item
              id="reset-chips"
              icon={Icon.Coins}
              title="Reset Chips"
              detail={detail}
              actions={actionPanel("reset")}
            />
          )}
        </>
      )}
    </List>
  );
}
