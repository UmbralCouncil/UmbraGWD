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
      release-bundle = pkgs.runCommand "umbra-gwd-0.4.0-${system}.tar.zst" {
        nativeBuildInputs = [ pkgs.gnutar pkgs.zstd ];
      } ''
        mkdir -p bundle/bin bundle/lib/umbra-gwd bundle/share
        cp -R ${self.packages.${system}.default}/lib/umbra-gwd/. bundle/lib/umbra-gwd/
        cp -R ${self.packages.${system}.default}/share/. bundle/share/
        cp -RL ${pkgs.electron}/libexec/electron bundle/lib/umbra-gwd/electron-runtime
        cat > bundle/bin/umbra-gwd <<'SH'
        #!/bin/sh
        root="$(CDPATH= cd -- "$(dirname -- "$0")/../lib/umbra-gwd" && pwd)"
        exec "$root/electron-runtime/electron" "$root" "$@"
        SH
        chmod 0555 bundle/bin/umbra-gwd
        if find bundle -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.map' \) | grep -q .; then
          echo 'Development source leaked into Umbra GWD release' >&2
          exit 1
        fi
        tar --sort=name --mtime='@1' --owner=0 --group=0 --numeric-owner \
          -C bundle -cf - . | zstd -19 -T0 -o $out
      '';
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
