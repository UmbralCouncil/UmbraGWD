{ pkgs ? import <nixpkgs> {} }:
pkgs.mkShell {
  packages = [ pkgs.nodejs pkgs.electron pkgs.chromium ];
  UMBRA_ELECTRON_PATH = "${pkgs.electron}/bin/electron";
  ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
}
