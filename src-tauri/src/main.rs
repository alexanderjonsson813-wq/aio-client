// Förhindrar att ett extra konsolfönster öppnas på Windows i release-byggen.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    aio_client_lib::run()
}
