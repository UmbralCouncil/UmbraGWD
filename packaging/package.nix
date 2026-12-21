{ lib, stdenvNoCC, electron, makeWrapper, copyDesktopItems, makeDesktopItem }:
stdenvNoCC.mkDerivation {
  pname = "umbra-gwd";
  version = "0.4.5";
  src = lib.cleanSourceWith {
    src = ../.;
    filter = path: type:
      let
        name = baseNameOf path;
        pathString = toString path;
        releaseAssets = "${toString ../.}/dist/release-assets";
      in
      !(builtins.elem name [ ".git" "node_modules" "test-results" "result" ])
      && pathString != releaseAssets
      && !(lib.hasPrefix "${releaseAssets}/" pathString);
  };
  nativeBuildInputs = [ makeWrapper copyDesktopItems ];
  dontBuild = true;
  desktopItems = [ (makeDesktopItem {
    name = "umbra-gwd";
    desktopName = "Umbra GWD";
    comment = "Design websites visually and in HTML, CSS and JavaScript";
    exec = "umbra-gwd";
    icon = "umbra-gwd";
    categories = [ "Development" "WebDevelopment" ];
    startupWMClass = "umbra-gwd";
  }) ];
  installPhase = ''
    runHook preInstall
    # A release with index.html but missing Vite's hashed assets opens as a
    # black Electron window. Validate references before copying the bundle.
    grep -q '\./assets/' dist/index.html
    for asset in $(grep -oE '\./assets/[^" ]+' dist/index.html); do
      test -f "dist/''${asset#./}" || {
        echo "Missing frontend asset: $asset" >&2
        exit 1
      }
    done
    mkdir -p $out/lib/umbra-gwd $out/bin $out/share/icons/hicolor/scalable/apps
    cp -r dist electron shared package.json $out/lib/umbra-gwd/
    cp assets/logo.svg $out/share/icons/hicolor/scalable/apps/umbra-gwd.svg
    makeWrapper ${electron}/bin/electron $out/bin/umbra-gwd \
      --add-flags "$out/lib/umbra-gwd" \
      --set CHROME_DEVEL_SANDBOX /run/wrappers/bin/__chromium-suid-sandbox
    runHook postInstall
  '';
  meta = {
    description = "Umbra graphical web designer";
    mainProgram = "umbra-gwd";
    platforms = [ "x86_64-linux" "aarch64-linux" ];
  };
}
