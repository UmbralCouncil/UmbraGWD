{
  description = "Umbra GWD graphical web designer";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
  outputs = { self, nixpkgs }: let
    systems = [ "x86_64-linux" "aarch64-linux" ];
    each = nixpkgs.lib.genAttrs systems;
  in {
    packages = each (system: let pkgs = import nixpkgs { inherit system; }; in {
      default = pkgs.callPackage ./packaging/package.nix {};
      umbra-gwd = self.packages.${system}.default;
    });
    apps = each (system: {
      default = { type = "app"; program = "${self.packages.${system}.default}/bin/umbra-gwd"; };
    });
    devShells = each (system: let pkgs = import nixpkgs { inherit system; }; in {
      default = pkgs.mkShell {
        packages = [ pkgs.nodejs pkgs.electron pkgs.chromium ];
        UMBRA_ELECTRON_PATH = "${pkgs.electron}/bin/electron";
        ELECTRON_SKIP_BINARY_DOWNLOAD = "1";
      };
    });
  };
}
