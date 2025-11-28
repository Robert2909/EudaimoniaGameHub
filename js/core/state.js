// js/core/state.js

export const AppState = {
  currentPage: "hub"
};

export function setCurrentPage(pageId) {
  AppState.currentPage = pageId;
}

export function getCurrentPage() {
  return AppState.currentPage;
}
