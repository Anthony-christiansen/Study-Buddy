// Keeps old D361 links working. Before v2.0.0 the site root WAS the D361 guide, so links like
// https://…/Study-Buddy/#task1 pointed at its sections. Any hash that is not an app route
// ("#/…") is forwarded to the preserved guide with the same anchor.
(function () {
  var h = location.hash;
  if (h && h.length > 1 && h.charAt(1) !== "/") {
    location.replace("courses/d361/legacy/index.html" + h);
  }
})();
