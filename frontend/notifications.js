
let notificationRequestRunning = false;

function addNotificationStyles() {
  if (document.getElementById("notification-styles")) return;

  const style = document.createElement("style");
  style.id = "notification-styles";

  style.textContent = `
    .topbar > .topbar-actions {
      display: flex !important;
      align-items: center !important;
      justify-content: flex-end !important;
      gap: 12px !important;
      margin-left: auto !important;
      flex-shrink: 0 !important;
      order: 9999 !important;
    }

    .topbar-actions > .notification-wrapper {
      position: relative;
      display: flex;
      align-items: center;
      flex-shrink: 0;
      order: 1 !important;
      margin: 0 !important;
    }

    .topbar-actions > .usermenu {
      flex-shrink: 0;
      order: 2 !important;
      margin: 0 !important;
    }

    /* Notification button */
    .notification-bell {
      position: relative;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      padding: 0;
      border: 1px solid #e4e5e1;
      border-radius: 50%;
      background: #fffefa;
      color: #244b53;
      cursor: pointer;
      transition: background 0.2s ease;
    }

    .notification-bell:hover {
      background: #eef4f2;
    }

    .notification-bell svg {
      width: 20px;
      height: 20px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.7;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .notification-count {
      position: absolute;
      top: -5px;
      right: -5px;
      min-width: 18px;
      height: 18px;
      padding: 0 4px;
      border-radius: 20px;
      background: #c64c4c;
      color: white;
      font-size: 11px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .notification-count[hidden] {
      display: none;
    }

    /* Notification dropdown */
    .notification-panel {
      display: none;
      position: absolute;
      top: 52px;
      right: 0;
      width: 340px;
      max-width: calc(100vw - 30px);
      max-height: 420px;
      overflow-y: auto;
      background: #fffefa;
      border: 1px solid #e4e5e1;
      border-radius: 14px;
      box-shadow: 0 12px 35px rgba(0,0,0,.12);
      z-index: 1000;
      color: #171817;
    }

    .notification-panel.open {
      display: block;
    }

    .notification-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 15px;
      border-bottom: 1px solid #e9e9e5;
    }

    .notification-heading strong {
      font-size: 15px;
    }

    .notification-heading button {
      border: none;
      background: none;
      color: #315f68;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }

    .notification-item {
      padding: 13px 15px;
      border-bottom: 1px solid #efefeb;
      cursor: pointer;
      font-size: 13px;
      line-height: 1.5;
    }

    .notification-item:hover {
      background: #f5f7f4;
    }

    .notification-item.unread {
      background: #edf4f1;
    }

    .notification-item:last-child {
      border-bottom: none;
    }

    .notification-empty {
      padding: 25px 15px;
      text-align: center;
      color: #777;
      font-size: 13px;
    }

    @media (max-width: 500px) {
      .topbar > .topbar-actions {
        gap: 7px !important;
      }

      .notification-bell {
        width: 38px;
        height: 38px;
      }

      .notification-panel {
        right: -45px;
      }
    }
  `;

  document.head.appendChild(style);
}

function createNotificationUI() {
  const topbar = document.querySelector(".topbar");

  if (!topbar) return;

  addNotificationStyles();

  const userMenu = topbar.querySelector(".usermenu");

  topbar.querySelectorAll(
  ".notification-wrapper, #notification-bell, .notification-bell"
).forEach(function (element) {
  element.remove();
});

  let actions = topbar.querySelector(".topbar-actions");

  if (!actions) {
    actions = document.createElement("div");
    actions.className = "topbar-actions";
  }
  topbar.appendChild(actions);

  if (userMenu) {
    actions.appendChild(userMenu);
  }

  const wrapper = document.createElement("div");
  wrapper.id = "notification-wrapper";
  wrapper.className = "notification-wrapper";

  
  const bell = document.createElement("button");
  bell.id = "notification-bell";
  bell.className = "notification-bell";
  bell.type = "button";
  bell.setAttribute("aria-label", "Notifications");
  bell.setAttribute("aria-expanded", "false");

  bell.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
      <path d="M10 21h4"/>
    </svg>
  `;

  const count = document.createElement("span");
  count.id = "notification-count";
  count.className = "notification-count";
  count.hidden = true;

  bell.appendChild(count);

  const panel = document.createElement("div");
  panel.id = "notification-panel";
  panel.className = "notification-panel";

  const heading = document.createElement("div");
  heading.className = "notification-heading";

  const title = document.createElement("strong");
  title.textContent = "Notifications";

  const markAll = document.createElement("button");
  markAll.id = "mark-all-notifications-read";
  markAll.type = "button";
  markAll.textContent = "Mark all as read";

  heading.append(title, markAll);

  const list = document.createElement("div");
  list.id = "notification-list";

  panel.append(heading, list);
  wrapper.append(bell, panel);

  if (userMenu) {
    actions.insertBefore(wrapper, userMenu);
  } else {
    actions.appendChild(wrapper);
  }
  bell.addEventListener("click", function (event) {
    event.stopPropagation();

    const isOpen = panel.classList.toggle("open");
    bell.setAttribute("aria-expanded", String(isOpen));

    if (isOpen) {
      loadNotifications();
    }
  });

  markAll.addEventListener("click", async function (event) {
    event.stopPropagation();

    const result = await api("/notifications/read-all", {
      method: "PUT"
    });

    if (result && result.ok) {
      await loadNotifications();
    }
  });

  panel.addEventListener("click", function (event) {
    event.stopPropagation();
  });

  document.addEventListener("click", function (event) {
    if (!wrapper.contains(event.target)) {
      panel.classList.remove("open");
      bell.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      panel.classList.remove("open");
      bell.setAttribute("aria-expanded", "false");
    }
  });
}


function renderNotifications(notifications) {
  const list = document.getElementById("notification-list");

  if (!list) return;

  list.replaceChildren();

  if (!notifications || notifications.length === 0) {
    const empty = document.createElement("div");
    empty.className = "notification-empty";
    empty.textContent = "You don't have any notifications yet.";
    list.appendChild(empty);
    return;
  }

  notifications.forEach(function (notification) {
    const item = document.createElement("div");

    item.className = "notification-item";

    if (!notification.is_read) {
      item.classList.add("unread");
    }

    const message = document.createElement("div");
    message.textContent = notification.message;

    const date = document.createElement("small");
    date.style.display = "block";
    date.style.marginTop = "6px";
    date.style.color = "#858585";

    const parsedDate = new Date(notification.created_at);

    if (!Number.isNaN(parsedDate.getTime())) {
      date.textContent = parsedDate.toLocaleString();
    }

    item.append(message, date);

    item.addEventListener("click", async function () {
      if (!notification.is_read) {
        const result = await api(
          "/notifications/" + notification.notification_id + "/read",
          { method: "PUT" }
        );

        if (!result || !result.ok) return;

        await loadNotifications();
      }
    });

    list.appendChild(item);
  });
}
async function loadNotifications() {
  if (notificationRequestRunning) return;

  notificationRequestRunning = true;

  try {
    const result = await api("/notifications");

    if (!result || !result.ok) return;

    const data = result.data;

    const count = document.getElementById("notification-count");

    if (count) {
      const unread = Number(data.unread_count || 0);

      count.textContent = unread > 99 ? "99+" : String(unread);
      count.hidden = unread === 0;
    }

    renderNotifications(data.notifications || []);

  } catch (error) {
    console.error("Could not load notifications:", error);
  } finally {
    notificationRequestRunning = false;
  }
}
function initializeNotifications() {
  createNotificationUI();

  if (!document.getElementById("notification-wrapper")) return;

  loadNotifications();

  setInterval(loadNotifications, 10000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeNotifications);
} else {
  initializeNotifications();
}