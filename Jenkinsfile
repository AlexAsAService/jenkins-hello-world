pipeline {
  agent {
    label 'linux && buildkit && nodejs'
  }

  options {
    skipDefaultCheckout()
    timestamps()
    disableConcurrentBuilds()
  }

  parameters {
    string(
      name: 'REGISTRY',
      defaultValue: 'ghcr.io',
      description: 'Docker registry')
    string(
      name: 'IMAGE_NAME',
      defaultValue: '',
      description: 'Fully qualified container image name')
  }

  stages {
    stage('Validate Config') {
      steps {
        sh '''
          : "${REGISTRY:?REGISTRY is required}"
          : "${IMAGE_NAME:?IMAGE_NAME is required}"
        '''
      }
    }
    stage('Checkout') {
      steps {
        checkout scm
      }
    }
    stage('Install') {
      steps {
        sh 'npm ci'
      }
    }
    stage('Quality Gates') {
      parallel {
        stage('NPM Audit') {
          steps {
            sh 'npm audit --omit=dev --audit-level=moderate'
          }
        }
        stage('Test') {
          steps {
            sh 'rm -rf reports'
            sh 'npm run test:ci'
          }

          post {
            always {
              junit 'reports/junit.xml'
            }
          }
        }        
      }
    }
    stage('Build') {
      steps {
        sh 'npm run build'
      }
    }
    stage('Containerize') {
      steps {
        sh 'docker build -t "$IMAGE_NAME:$BUILD_NUMBER" .'
      }
    }
    stage('Publish Image') {
      steps {
        withCredentials([usernamePassword(
          credentialsId: 'registry-credentials',
          usernameVariable: 'REGISTRY_USER',
          passwordVariable: 'REGISTRY_TOKEN'
        )]) {
          sh '''
            set +x
            set -eu
            umask 077

            export DOCKER_CONFIG="$(mktemp -d)"
            trap 'rm -rf "$DOCKER_CONFIG"' EXIT

            AUTH="$(printf '%s:%s' "$REGISTRY_USER" "$REGISTRY_TOKEN" | base64 -w0)"

            printf '{"auths": {"%s": {"auth": "%s"}}}' \
              "$REGISTRY" "$AUTH" \
              > "$DOCKER_CONFIG/config.json"
            
            unset AUTH

            buildctl build \
              --frontend dockerfile.v0 \
              --local context=. \
              --local dockerfile \
              --output type=image,name="$IMAGE_NAME:$BUILD_NUMBER",push=true
          '''
        }
      }
    }
  }

  post {
    success {
      echo "Successfully built ${env.IMAGE_NAME}:${env.BUILD_NUMBER}"
    }

    failure{
      echo "Build failed"
    }
  }
}
