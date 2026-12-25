output "state_bucket" {
  description = "Bucket name for the backend blocks in the environment roots."
  value       = aws_s3_bucket.state.bucket
}
