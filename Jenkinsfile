pipeline {
  agent {
    label 'linux && docker && nodejs'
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

            export DOCKER_CONFIG="$(mktemp -d)"
            trap 'rm -rf "$DOCKER_CONFIG"' EXIT

            printf '%s' "$REGISTRY_TOKEN" | \
              docker login "$REGISTRY" --username "$REGISTRY_USER" --password-stdin

            docker push "$IMAGE_NAME:$BUILD_NUMBER"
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
