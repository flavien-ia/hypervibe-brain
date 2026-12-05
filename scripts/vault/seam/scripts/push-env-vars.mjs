#!/usr/bin/env node
// push-env-vars.mjs - Stands in for the harness's helper, in a plugin that carries the vault only.
//
// The vault's input window can, in a Hypervibe harness, send what the person typed straight to a
// project's .env and its hosting (launch.mjs collect, through this helper). A plugin without a
// harness (Hypervibe Brain) has no project to send to: this stand-in refuses, says why, and reads
// nothing from its standard input. Storing a key in the vault itself (launch.mjs add) never comes
// here and works as everywhere.

process.stderr.write(
  "Ce plugin garde les clés dans le coffre, il ne les envoie pas vers un projet : c'est le travail d'un harnais Hypervibe. / " +
    "This plugin keeps keys in the vault; sending them to a project is the work of a Hypervibe harness.\n",
);
process.exit(1);
