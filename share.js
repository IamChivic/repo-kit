/* Build the share bar with Socializer (https://github.com/vaakash/socializer).
   If the CDN script did not load, take the empty bar off the page. */
(function () {
  if (typeof socializer !== "function") {
    const bar = document.querySelector(".share-row");
    if (bar) bar.remove();
    return;
  }
  socializer(".socializer");
})();
