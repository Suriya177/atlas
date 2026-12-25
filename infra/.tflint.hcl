plugin "terraform" {
  enabled = true
  preset  = "all"
}

# Files are grouped by purpose instead of main/variables/outputs only.
rule "terraform_standard_module_structure" {
  enabled = false
}
