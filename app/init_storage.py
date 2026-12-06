"""Create the local S3 bucket once storage has started."""
import time
from botocore.exceptions import ClientError
from app.main import s3_client

client = s3_client()
for attempt in range(60):
    try:
        client.head_bucket(Bucket='vocabulary')
        break
    except ClientError as error:
        if error.response['ResponseMetadata']['HTTPStatusCode'] == 404:
            client.create_bucket(Bucket='vocabulary')
            break
        if attempt == 59:
            raise
    except Exception:
        if attempt == 59:
            raise
    time.sleep(1)
