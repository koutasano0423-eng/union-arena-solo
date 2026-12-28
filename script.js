java
"use strict";

/* ==============================
   基本設定
============================== */

const STORAGE_KEY = "cardSoloAppIntegratedV1";

const $ = (id) => {
  return document.getElementById(id);
};

let state = {
  cards: [],
  deck: [],
  game: {
    started: false,
    deck: [],
    hand: [],
    field: [],
    trash: [],
    turn: 1
  }
};

let longPressTimer = null;
let longPressTriggered = false;
let detailCard = null;
let detailArea = "";
let messageTimer = null;

/* ==============================
   初期化
============================== */

document.addEventListener("DOMContentLoaded", () => {
  loadState();
  bindEvents();
  render();
});

/* ==============================
   保存・読み込み
============================== */

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (!saved) {
    return;
  }

  try {
    const parsed = JSON.parse(saved);

    state = {
      cards: Array.isArray(parsed.cards) ? parsed.cards : [],
      deck: Array.isArray(parsed.deck) ? parsed.deck : [],
      game: {
        started: Boolean(parsed.game?.started),
        deck: Array.isArray(parsed.game?.deck)
          ? parsed.game.deck
          : [],
        hand: Array.isArray(parsed.game?.hand)
          ? parsed.game.hand
          : [],
        field: Array.isArray(parsed.game?.field)
          ? parsed.game.field
          : [],
        trash: Array.isArray(parsed.game?.trash)
          ? parsed.game.trash
          : [],
        turn: Number(parsed.game?.turn) || 1
      }
    };
  } catch (error) {
    console.error("保存データを読み込めませんでした", error);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ==============================
   イベント設定
============================== */

function bindEvents() {
  $("editDeckButton").addEventListener("click", openDeckModal);
  $("closeDeckModalButton").addEventListener("click", closeDeckModal);
  $("registerCardButton").addEventListener("click", registerCard);
  $("saveDeckButton").addEventListener("click", saveDeck);
  $("clearDeckButton").addEventListener("click", clearDeck);
  $("startGameButton").addEventListener("click", startGame);
  $("drawButton").addEventListener("click", drawCard);
  $("endTurnButton").addEventListener("click", endTurn);

  $("closeDetailButton").addEventListener(
    "click",
    closeDetailModal
  );

  $("detailCloseButton").addEventListener(
    "click",
    closeDetailModal
  );

  $("detailToHandButton").addEventListener(
    "click",
    () => moveDetailCard("hand")
  );

  $("detailToFieldButton").addEventListener(
    "click",
    () => moveDetailCard("field")
  );

  $("detailToTrashButton").addEventListener(
    "click",
    () => moveDetailCard("trash")
  );

  $("detailRotateButton").addEventListener(
    "click",
    toggleDetailRotation
  );

  $("deckModal").addEventListener("click",(event) => {
    if (event.target === $("deckModal")) {
      closeDeckModal();
    }
  });

  $("detailModal").addEventListener("click", (event) => {
    if (event.target === $("detailModal")) {
      closeDetailModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeDeckModal();
      closeDetailModal();
    }
  });
}

/* ==============================
   カード登録・デッキ編集
============================== */

async function registerCard() {
  const number = $("cardNumberInput").value.trim();
  const name = $("cardNameInput").value.trim();
  const text = $("cardTextInput").value.trim();
  const imageFile = $("cardImageInput").files[0];

  if (!name) {
    showMessage("カード名を入力してください");
    return;
  }

  let image = "";

  if (imageFile) {
    image = await resizeImage(imageFile);
  }

  const card = {
    id: createId(),
    number,
    name,
    text,
    image,
    quantity: 0
  };

  state.cards.push(card);
  saveState();

  $("cardNumberInput").value = "";
  $("cardNameInput").value = "";
  $("cardTextInput").value = "";
  $("cardImageInput").value = "";

  renderDeckEditor();
  showMessage("カードを登録しました");
}

function deleteCard(cardId) {
  const card = state.cards.find((item) => item.id === cardId);

  if (!card) {
    return;
  }

  if (card.quantity > 0) {
    showMessage("デッキからカードを0枚にしてから削除してください");
    return;
  }

  state.cards = state.cards.filter(
    (item) => item.id !== cardId
  );

  saveState();
  renderDeckEditor();
  showMessage("カードを削除しました");
}

function changeQuantity(cardId, amount) {
  const card = state.cards.find((item) => item.id === cardId);

  if (!card) {
    return;
  }

  const total = getDeckTotal();
  const nextQuantity = Math.max(
    0,
    Math.min(4, card.quantity + amount)
  );

  if (amount > 0 && total >= 50) {
    showMessage("デッキは50枚までです");
    return;
  }

  card.quantity = nextQuantity;
  saveState();
  renderDeckEditor();
}

function getDeckTotal() {
  return state.cards.reduce((total, card) => {
    return total + Number(card.quantity || 0);
  }, 0);
}

function clearDeck() {
  state.cards.forEach((card) => {
    card.quantity = 0;
  });

  saveState();
  renderDeckEditor();
  showMessage("デッキ枚数を0にしました");
}

function saveDeck() {
  const total = getDeckTotal();

  if (total !== 50) {
    showMessage(`デッキは50枚にしてください。現在${total}枚です`);
    return;
  }

  state.deck = [];

  state.cards.forEach((card) => {
    for (let index = 0; index < card.quantity; index++) {
      state.deck.push(createGameCardData(card));
    }
  });

  saveState();
  closeDeckModal();
  showMessage("デッキを保存しました");
}

function createGameCardData(card) {
  return {
    instanceId: createId(),
    cardId: card.id,
    number: card.number,
    name: card.name,
    text: card.text || "",
    image: card.image || "",
    rotated: false
  };
}

/* ==============================
   ゲーム処理
============================== */

function startGame() {
  if (state.deck.length !== 50) {
    showMessage("先に50枚のデッキを保存してください");
    openDeckModal();
    return;
  }

  const shuffled = shuffle(
    state.deck.map((card) => ({
      ...card,
      rotated: false
    }))
  );

  state.game = {
    started: true,
    deck: shuffled,
    hand: [],
    field: [],
    trash: [],
    turn: 1
  };

  for (let index = 0; index < 7; index++) {
    drawCard(false);
  }

  saveState();
  render();
  showMessage("ゲームを開始しました");
}

function drawCard(showNotice = true) {
  if (!state.game.started) {
    showMessage("先にゲームを開始してください");
    return;
  }

  if (state.game.deck.length === 0) {
    showMessage("山札がありません");
    return;
  }

  const card = state.game.deck.shift();
  state.game.hand.push(card);

  saveState();
  render();

  if (showNotice) {
    showMessage("カードを1枚ドローしました");
  }
}

function endTurn() {
  if (!state.game.started) {
    showMessage("先にゲームを開始してください");
    return;
  }

  state.game.turn += 1;
  saveState();
  render();
  showMessage(`ターン${state.game.turn}です`);
}

function playCard(instanceId) {
  const index = state.game.hand.findIndex(
    (card) => card.instanceId === instanceId
  );

  if (index === -1) {
    return;
  }

  const card = state.game.hand.splice(index, 1)[0];

  /*
   * 「アクティブで登場」を含むカードは縦向き。
   * それ以外のカードは横向き。
   */
  card.rotated = !hasActiveEntryText(card);

  state.game.field.push(card);

  saveState();
  render();

  showMessage(
    card.rotated
      ? "横向きで場に出しました"
      : "縦向きで場に出しました"
  );
}

function sendFieldToTrash(instanceId) {
  const index = state.game.field.findIndex(
    (card) => card.instanceId === instanceId
  );

  if (index === -1) {
    return;
  }

  const card = state.game.field.splice(index, 1)[0];
  state.game.trash.push(card);

  saveState();
  render();
  showMessage("捨て札へ送りました");
}

function hasActiveEntryText(card) {
  const text = card.text || "";

  return text.includes("アクティブで登場");
}

/* ==============================
   カード詳細
============================== */

function openDetailModal(card, area) {
  detailCard = card;
  detailArea = area;

  $("detailName").textContent = card.name || "カード名なし";
  $("detailNumber").textContent = card.number || "番号なし";
  $("detailText").textContent = card.text || "カードテキストなし";
  $("detailArea").textContent = getAreaName(area);

  if (area === "field") {
    $("detailOrientation").textContent = card.rotated
      ? "横向き"
      : "縦向き";
  } else {
    $("detailOrientation").textContent = "場に出したときに決定";
  }

  const imageArea = $("detailImageArea");
  imageArea.innerHTML = "";

  if (card.image) {
    const image = document.createElement("img");
    image.src = card.image;
    image.alt = card.name || "カード画像";
    imageArea.appendChild(image);
  } else {
    imageArea.textContent = "画像なし";
  }

  updateDetailButtons();

  $("detailModal").classList.remove("hidden");
  $("detailModal").setAttribute("aria-hidden", "false");
}

function closeDetailModal() {
  $("detailModal").classList.add("hidden");
  $("detailModal").setAttribute("aria-hidden", "true");

  detailCard = null;
  detailArea = "";
}

function updateDetailButtons() {
  $("detailToHandButton").classList.toggle(
    "hidden",
    detailArea === "hand"
  );

  $("detailToFieldButton").classList.toggle(
    "hidden",
    detailArea === "field"
  );

  $("detailToTrashButton").classList.toggle(
    "hidden",
    detailArea === "trash"
  );

  $("detailRotateButton").classList.toggle(
    "hidden",
    detailArea !== "field"
  );
}

function moveDetailCard(targetArea) {
  if (!detailCard || !detailArea) {
    return;
  }

  const sourceArray = getAreaArray(detailArea);
  const targetArray = getAreaArray(targetArea);

  if (!sourceArray || !targetArray) {
    return;
  }

  const index = sourceArray.findIndex(
    (card) => card.instanceId === detailCard.instanceId
  );

  if (index === -1) {
    closeDetailModal();
    return;
  }

  const card = sourceArray.splice(index, 1)[0];

  if (targetArea === "field") {
    card.rotated = !hasActiveEntryText(card);
  }

  targetArray.push(card);

  saveState();
  closeDetailModal();
  render();

  showMessage(
    `${card.name}を${getAreaName(targetArea)}へ移動しました`
  );
}

function toggleDetailRotation() {
  if (!detailCard || detailArea !== "field") {
    return;
  }

  const card = state.game.field.find(
    (item) => item.instanceId === detailCard.instanceId
  );

  if (!card) {
    return;
  }

  card.rotated = !card.rotated;

  saveState();
  closeDetailModal();
  render();

  showMessage(card.rotated ? "横向きにしました" : "縦向きにしました");
}

function getAreaArray(area) {
  if (area === "hand") {
    return state.game.hand;
  }

  if (area === "field") {
    return state.game.field;
  }

  if (area === "trash") {
    return state.game.trash;
  }

  return null;
}

function getAreaName(area) {
  const names = {
    hand: "手札",
    field: "場",
    trash: "捨て札"
  };

  return names[area] || "不明";
}

/* ==============================
   長押し処理
============================== */

function addLongPressEvents(button, card, area) {
  let startX = 0;
  let startY = 0;

  const clearPress = () => {
    clearTimeout(longPressTimer);
    button.classList.remove("long-pressing");
  };

  button.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    startY = event.clientY;
    longPressTriggered = false;

    button.classList.add("long-pressing");

    longPressTimer = setTimeout(() => {
      longPressTriggered = true;
      button.classList.remove("long-pressing");

      openDetailModal(card, area);

      if (navigator.vibrate) {
        navigator.vibrate(40);
      }
    }, 600);
  });

  button.addEventListener("pointermove", (event) => {
    const moveX = Math.abs(event.clientX - startX);
    const moveY = Math.abs(event.clientY - startY);

    if (moveX > 12 || moveY > 12) {
      clearPress();
    }
  });

  button.addEventListener("pointerup", clearPress);
  button.addEventListener("pointercancel", clearPress);
  button.addEventListener("pointerleave", clearPress);
}

/* ==============================
   描画
============================== */

function render() {
  renderGame();
  renderDeckEditor();

  $("statusText").textContent = state.game.started
    ? `ターン${state.game.turn}`
    : state.deck.length === 50
      ? "50枚デッキ保存済み"
      : "デッキを作成してください";
}

function renderGame() {
  const game = state.game;

  $("deckCount").textContent = game.deck.length;
  $("handCount").textContent = game.hand.length;
  $("fieldCount").textContent = game.field.length;
  $("trashCount").textContent = game.trash.length;

  renderArea("handArea", game.hand, "hand");
  renderArea("fieldArea", game.field, "field");
  renderArea("trashArea", game.trash, "trash");
}

function renderArea(elementId, cards, area) {
  const element = $(elementId);
  element.innerHTML = "";

  if (!cards.length) {
    element.classList.add("empty-area");
    element.textContent =
      area === "hand"
        ? "手札はありません"
        : area === "field"
          ? "場にカードはありません"
          : "捨て札はありません";
    return;
  }

  element.classList.remove("empty-area");

  cards.forEach((card) => {
    element.appendChild(createGameCard(card, area));
  });
}

function createGameCard(card, area) {
  const button = document.createElement("button");

  button.type = "button";
  button.className = "game-card";
  button.title = "タップで操作、長押しで詳細";

  if (area === "field" && card.rotated) {
    button.classList.add("rotated-card");
  }

  if (card.image) {
    const image = document.createElement("img");
    image.src = card.image;
    image.alt = card.name;
    image.loading = "lazy";
    button.appendChild(image);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "card-placeholder";
    placeholder.textContent = card.name;
    button.appendChild(placeholder);
  }

  const name = document.createElement("span");
  name.className = "game-card-name";
  name.textContent = card.name;
  button.appendChild(name);

  addLongPressEvents(button, card, area);

  button.addEventListener("click", () => {
    if (longPressTriggered) {
      longPressTriggered = false;
      return;
    }

    if (area === "hand") {
      playCard(card.instanceId);
    }

    if (area === "field") {
      sendFieldToTrash(card.instanceId);
    }

    if (area === "trash") {
      moveCardDirectly(card, "hand");
    }
  });

  return button;
}

function moveCardDirectly(card, targetArea) {
  const sourceArea = findCardArea(card.instanceId);

  if (!sourceArea) {
    return;
  }

  const sourceArray = getAreaArray(sourceArea);
  const targetArray = getAreaArray(targetArea);
  const index = sourceArray.findIndex(
    (item) => item.instanceId === card.instanceId
  );

  if (index === -1) {
    return;
  }

  const movedCard = sourceArray.splice(index, 1)[0];
  targetArray.push(movedCard);

  saveState();
  render();
  showMessage(`${movedCard.name}を手札へ戻しました`);
}

function findCardArea(instanceId) {
  const areas = ["hand", "field", "trash"];

  return areas.find((area) => {
    return getAreaArray(area).some(
      (card) => card.instanceId === instanceId
    );
  });
}

/* ==============================
   デッキ編集画面
============================== */

function openDeckModal() {
  renderDeckEditor();
  $("deckModal").classList.remove("hidden");
}

function closeDeckModal() {
  $("deckModal").classList.add("hidden");
}

function renderDeckEditor() {
  $("deckTotal").textContent = getDeckTotal();

  const total = getDeckTotal();
  const message = $("deckMessage");

  if (total === 50) {
    message.textContent = "使用可能なデッキです";
    message.style.color = "#15803d";
  } else {
    message.textContent = "50枚に調整してください";
    message.style.color = "#dc2626";
  }

  const registeredList = $("registeredCardList");
  registeredList.innerHTML = "";

  state.cards.forEach((card) => {
    const row = document.createElement("div");
    row.className = "registered-card-row";

    row.appendChild(createMiniImage(card));

    const info = document.createElement("div");
    info.className = "card-info";

    const name = document.createElement("strong");
    name.textContent = card.name;

    const number = document.createElement("small");
    number.textContent = card.number || "番号なし";

    info.appendChild(name);
    info.appendChild(number);

    const controls = document.createElement("div");
    controls.className = "registered-controls";

    const deleteButton = document.createElement("button");
    deleteButton.className = "danger-button";
    deleteButton.type = "button";
    deleteButton.textContent = "削除";
    deleteButton.addEventListener(
      "click",
      () => deleteCard(card.id)
    );

    controls.appendChild(deleteButton);

    row.appendChild(info);
    row.appendChild(controls);
    registeredList.appendChild(row);
  });

  const deckEditor = $("deckEditor");
  deckEditor.innerHTML = "";

  state.cards
    .filter((card) => card.quantity > 0)
    .forEach((card) => {
      const row = document.createElement("div");
      row.className = "deck-card-row";

      row.appendChild(createMiniImage(card));

      const info = document.createElement("div");
      info.className = "card-info";

      const name = document.createElement("strong");
      name.textContent = card.name;

      const number = document.createElement("small");
      number.textContent = card.number || "番号なし";

      info.appendChild(name);
      info.appendChild(number);

      const controls = document.createElement("div");
      controls.className = "card-controls";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.addEventListener(
        "click",
        () => changeQuantity(card.id, -1)
      );

      const quantity = document.createElement("span");
      quantity.className = "quantity";
      quantity.textContent = card.quantity;

      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "＋";
      plus.addEventListener(
        "click",
        () => changeQuantity(card.id, 1)
      );

      controls.appendChild(minus);
      controls.appendChild(quantity);
      controls.appendChild(plus);

      row.appendChild(info);
      row.appendChild(controls);
      deckEditor.appendChild(row);
    });
}

function createMiniImage(card) {
  if (card.image) {
    const image = document.createElement("img");
    image.className = "mini-image";
    image.src = card.image;
    image.alt = card.name;
    return image;
  }

  const placeholder = document.createElement("div");
  placeholder.className = "mini-placeholder";
  placeholder.textContent = card.name;
  return placeholder;
}

/* ==============================
   補助処理
============================== */

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function shuffle(array) {
  const copied = [...array];

  for (let index = copied.length - 1; index > 0; index--) {
    const randomIndex = Math.floor(
      Math.random() * (index + 1)
    );

    [copied[index], copied[randomIndex]] = [
      copied[randomIndex],
      copied[index]
    ];
  }

  return copied;
}

function showMessage(text) {
  const message = $("message");

  message.textContent = text;
  message.classList.remove("hidden");

  clearTimeout(messageTimer);

  messageTimer = setTimeout(() => {
    message.classList.add("hidden");
  }, 2200);
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const image = new Image();

      image.onload = () => {
        const maxSize = 600;
        const scale = Math.min(
          1,
          maxSize / Math.max(image.width, image.height)
        );

        const canvas = document.createElement("canvas");

        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        const context = canvas.getContext("2d");

        context.drawImage(
          image,
          0,
          0,
          canvas.width,
          canvas.height
        );

        resolve(
          canvas.toDataURL("image/jpeg", 0.82)
        );
      };

      image.onerror = reject;
      image.src = reader.result;
    };

    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
