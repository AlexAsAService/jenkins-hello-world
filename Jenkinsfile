pipeline {
  agent {
    label 'linux && docker && nodejs'
  }

  options {
    skipDefaultCheckout()
    timestamps()
    disableConcurrentBuilds()
  }

  environment {
    IMAGE = 'jenkins-hello-world'
  }

  stages {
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
        sh 'docker build -t "$IMAGE:$BUILD_NUMBER" .'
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
