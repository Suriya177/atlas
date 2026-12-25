mock_provider "aws" {
  source = "../testing/mocks"
}

run "state_bucket_is_protected" {
  command = plan

  assert {
    condition     = aws_s3_bucket.state.bucket == "atlas-tfstate-111122223333"
    error_message = "The name must match the backend blocks in environments/."
  }

  assert {
    condition     = aws_s3_bucket_versioning.state.versioning_configuration[0].status == "Enabled"
    error_message = "State must be versioned."
  }

  assert {
    condition     = aws_s3_bucket_public_access_block.state.restrict_public_buckets && aws_s3_bucket_public_access_block.state.block_public_policy
    error_message = "State must never be public."
  }
}
